import { isVaultFsError, type VaultFS, type VaultPath } from '@/platform/types'
import { isTrueFalse, readTests, solutionStub, splitFrontmatter, type VaultIndex } from '@/vault'
import { PROBLEMS_LIST } from '@/vault/contrib/problems-queries'
import { QUESTIONS_BANK } from '@/vault/contrib/questions-queries'
import { readTopicQuestions } from '@/vault/lazy'
import type { Bank } from './bank/format'
import {
  bankChallenge,
  bankQuestion,
  type ChallengePick,
  type QuestionPick,
  type VaultProblemRef,
  type VaultQuestionRef,
} from './engine/draw'
import type {
  InterviewDifficulty,
  InterviewLang,
  TrainingChallenge,
  TrainingQuestion,
} from './engine/types'

// What a training takes from the vault, through the other modules' named queries of the index
// (Questões' bank, Problemas' list) and the vault's own readers: never through another module's
// code. A question of the vault is read from its file when the training starts; a problem of the
// vault becomes the challenge with its tests.json, its statement and a starting stub, and has no
// reference solution (the person's own solutions are theirs, not an answer key).

/** Cases of a vault's problem shown as examples under the statement. */
const VAULT_EXAMPLES = 2

/** Every question of the vault's Questões (own topics and the courses' lessons), by where it is. */
export async function vaultQuestionRefs(index: VaultIndex): Promise<VaultQuestionRef[]> {
  const bank = await index.contribution(QUESTIONS_BANK)
  const seen = new Set<string>()
  const refs: VaultQuestionRef[] = []
  for (const topic of bank.topics) {
    for (const question of topic.questions) {
      // An id written twice (a copied file) is asked once.
      if (seen.has(question.id)) continue
      seen.add(question.id)
      refs.push({ id: question.id, path: topic.path, topic: topic.title })
    }
  }
  return refs
}

/** The vault's problems that can be a challenge: of a known difficulty and with nothing broken. */
export async function vaultProblemRefs(index: VaultIndex): Promise<VaultProblemRef[]> {
  const problems = await index.contribution(PROBLEMS_LIST)
  return problems.flatMap((problem) =>
    problem.issues.length === 0 && problem.difficulty !== undefined
      ? [{ dir: problem.dir, title: problem.title, difficulty: problem.difficulty }]
      : [],
  )
}

async function readTopic(fs: VaultFS, path: VaultPath) {
  try {
    return readTopicQuestions((await fs.readText(path)).text)
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return null
    throw error
  }
}

/**
 * The picks as a training shows them, in their order: the app's at once, the vault's read from
 * their files. A question of the vault no longer there (removed, its id changed) is left out.
 */
export async function resolveQuestions(
  fs: VaultFS,
  picks: readonly QuestionPick[],
): Promise<TrainingQuestion[]> {
  const paths = [
    ...new Set(picks.flatMap((pick) => (pick.from === 'vault' ? [pick.ref.path] : []))),
  ]
  const topics = new Map(
    await Promise.all(paths.map(async (path) => [path, await readTopic(fs, path)] as const)),
  )
  const out: TrainingQuestion[] = []
  for (const pick of picks) {
    if (pick.from === 'bank') {
      out.push(bankQuestion(pick.question))
      continue
    }
    const found = topics.get(pick.ref.path)?.questions.find((item) => item.id === pick.ref.id)
    if (found === undefined) continue
    const { content } = found
    const question: TrainingQuestion = {
      id: found.id,
      source: 'vault',
      shape: isTrueFalse(content.options) ? 'truefalse' : 'vault',
      topic: pick.ref.topic,
      prompt: content.question,
      options: [...content.options],
      answer: [...content.answer].sort((a, b) => a - b),
      path: pick.ref.path,
    }
    if (content.explanation !== undefined) question.explanation = content.explanation
    out.push(question)
  }
  return out
}

/** The statement of a problem: its problem.md without the frontmatter. */
async function statementOf(fs: VaultFS, dir: VaultPath): Promise<string> {
  try {
    return splitFrontmatter((await fs.readText(`${dir}/problem.md`)).text).body.trim()
  } catch (error) {
    if (isVaultFsError(error, 'not-found')) return ''
    throw error
  }
}

/**
 * The challenge as a training in `lang` shows it. A problem of the vault whose tests are missing
 * or invalid (or have no case) gives way to `fallback`, one of the app's.
 */
export async function resolveChallenge(
  fs: VaultFS,
  pick: ChallengePick,
  lang: InterviewLang,
  fallback: () => TrainingChallenge,
): Promise<TrainingChallenge> {
  if (pick.from === 'bank') return bankChallenge(pick.challenge, lang)
  const { ref } = pick
  const tests = await readTests(fs, ref.dir).catch(() => null)
  if (tests?.status !== 'ok' || tests.tests.cases.length === 0) return fallback()
  const statement = await statementOf(fs, ref.dir).catch(() => '')
  const { entry, cases } = tests.tests
  return {
    id: ref.dir,
    source: 'vault',
    title: ref.title,
    statement,
    entry,
    params: [],
    examples: Math.min(VAULT_EXAMPLES, cases.length),
    cases: cases.map((item) => ({ id: item.id, args: item.args, expected: item.expected })),
    starter: solutionStub(lang, entry),
    solution: null,
    dir: ref.dir,
  }
}

/** One of the app's challenges of `difficulty` (the nearest when it has none), for a fallback. */
export function bankFallback(
  bank: Bank,
  difficulty: InterviewDifficulty,
  lang: InterviewLang,
): TrainingChallenge {
  const challenge =
    bank.challenges.find((item) => item.difficulty === difficulty) ?? bank.challenges[0]
  if (challenge === undefined) throw new Error('the bank has no challenge')
  return bankChallenge(challenge, lang)
}
