import type { IndexedQuestionTopic } from '@/vault'

// The topics as the area shows them: my topics (by folder) and those of the courses (course,
// module), each group adding up its topics; the search by name; the choice of topics to practise.

interface Counts {
  total: number
  answered: number
  right: number
  wrong: number
}

export interface TreeGroup extends Counts {
  kind: 'group'
  /** Unique among the groups of the tree: the names of the groups above it and its own. */
  key: string
  name: string
  children: TreeNode[]
  /** Every topic below, in the order shown. */
  paths: string[]
}

export interface TreeTopic {
  kind: 'topic'
  topic: IndexedQuestionTopic
}

export type TreeNode = TreeGroup | TreeTopic

export interface QuestionTree {
  own: TreeNode[]
  course: TreeNode[]
}

const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim()
}

function build(
  topics: readonly IndexedQuestionTopic[],
  depth: number,
  prefix: string,
  sorted: boolean,
): TreeNode[] {
  const nodes: (TreeTopic | { kind: 'group'; name: string; members: IndexedQuestionTopic[] })[] = []
  const groups = new Map<string, IndexedQuestionTopic[]>()
  for (const topic of topics) {
    const name = topic.groups[depth]
    if (name === undefined) {
      nodes.push({ kind: 'topic', topic })
      continue
    }
    const members = groups.get(name)
    if (members === undefined) {
      const fresh = [topic]
      groups.set(name, fresh)
      nodes.push({ kind: 'group', name, members: fresh })
    } else {
      members.push(topic)
    }
  }
  const filled = nodes.map((node): TreeNode => {
    if (node.kind === 'topic') return node
    const key = `${prefix}/${node.name}`
    const children = build(node.members, depth + 1, key, sorted)
    const paths = children.flatMap((child) =>
      child.kind === 'topic' ? [child.topic.path] : child.paths,
    )
    const counts = node.members.reduce<Counts>(
      (sum, topic) => ({
        total: sum.total + topic.total,
        answered: sum.answered + topic.answered,
        right: sum.right + topic.right,
        wrong: sum.wrong + topic.wrong,
      }),
      { total: 0, answered: 0, right: 0, wrong: 0 },
    )
    return { kind: 'group', key, name: node.name, children, paths, ...counts }
  })
  if (!sorted) return filled
  const name = (node: TreeNode) => (node.kind === 'topic' ? node.topic.title : node.name)
  return filled.sort((a, b) =>
    a.kind === b.kind ? collator.compare(name(a), name(b)) : a.kind === 'group' ? -1 : 1,
  )
}

/**
 * The tree of the bank. My topics: folders first, then topics, each by name. Those of the courses
 * keep the courses' order. With a `query`, only the topics whose name (or a group's) has it.
 */
export function buildTree(topics: readonly IndexedQuestionTopic[], query: string): QuestionTree {
  const wanted = fold(query)
  const shown =
    wanted === ''
      ? topics
      : topics.filter((topic) =>
          [topic.title, ...topic.groups].some((name) => fold(name).includes(wanted)),
        )
  return {
    own: build(
      shown.filter((topic) => topic.source === 'own'),
      0,
      'own',
      true,
    ),
    course: build(
      shown.filter((topic) => topic.source === 'course'),
      0,
      'course',
      false,
    ),
  }
}

export type GroupSelection = 'all' | 'some' | 'none'

export function groupSelection(
  paths: readonly string[],
  chosen: ReadonlySet<string>,
): GroupSelection {
  const count = paths.filter((path) => chosen.has(path)).length
  if (count === 0) return 'none'
  return count === paths.length ? 'all' : 'some'
}

/** Chooses every one of `paths`, or none of them when every one was chosen. */
export function toggleTopics(chosen: ReadonlySet<string>, paths: readonly string[]): Set<string> {
  const next = new Set(chosen)
  if (groupSelection(paths, chosen) === 'all') for (const path of paths) next.delete(path)
  else for (const path of paths) next.add(path)
  return next
}

/** The share of answered questions whose last answer was right, rounded; null before any answer. */
export function percentRight(counts: { answered: number; right: number }): number | null {
  return counts.answered === 0 ? null : Math.round((counts.right / counts.answered) * 100)
}

/** How full the bar of accuracy is, 0 to 1: the same share as percentRight, 0 before any answer. */
export function rightShare(counts: { answered: number; right: number }): number {
  return counts.answered === 0 ? 0 : counts.right / counts.answered
}

/** The topic whose wrong answer is the latest, for "Você errou N questões de …"; null if none. */
export function worstRecentTopic(
  topics: readonly IndexedQuestionTopic[],
): IndexedQuestionTopic | null {
  let found: IndexedQuestionTopic | null = null
  let latest = ''
  for (const topic of topics) {
    for (const question of topic.questions) {
      if (question.state !== 'wrong') continue
      const at = question.lastAt ?? ''
      if (found === null || at > latest) {
        found = topic
        latest = at
      }
    }
  }
  return found
}

/** A run of topics shown together, under the names of the groups they are in (none for loose ones). */
export interface Shelf extends Counts {
  key: string
  names: string[]
  topics: IndexedQuestionTopic[]
  /** The shelf's own topics, for "Escolher todos". */
  paths: string[]
}

function sum(topics: readonly IndexedQuestionTopic[]): Counts {
  return topics.reduce<Counts>(
    (total, topic) => ({
      total: total.total + topic.total,
      answered: total.answered + topic.answered,
      right: total.right + topic.right,
      wrong: total.wrong + topic.wrong,
    }),
    { total: 0, answered: 0, right: 0, wrong: 0 },
  )
}

/**
 * The tree of a section laid out flat, as shelves: at each level the loose topics first, under the
 * names of the groups above them, then each group's shelves. A group with no topic of its own makes
 * no shelf; the shelves under it carry its name.
 */
export function shelves(nodes: readonly TreeNode[], names: readonly string[] = []): Shelf[] {
  const loose = nodes.flatMap((node) => (node.kind === 'topic' ? [node.topic] : []))
  const own: Shelf[] =
    loose.length === 0
      ? []
      : [
          {
            key: ['', ...names].join('/'),
            names: [...names],
            topics: loose,
            paths: loose.map((topic) => topic.path),
            ...sum(loose),
          },
        ]
  return [
    ...own,
    ...nodes.flatMap((node) =>
      node.kind === 'group' ? shelves(node.children, [...names, node.name]) : [],
    ),
  ]
}

/** A topic's questions as shares of the whole: last answered right, wrong, and not answered. */
export function stateShares(counts: { total: number; right: number; wrong: number }): {
  right: number
  wrong: number
  open: number
} {
  if (counts.total <= 0) return { right: 0, wrong: 0, open: 0 }
  const open = Math.max(0, counts.total - counts.right - counts.wrong)
  return {
    right: counts.right / counts.total,
    wrong: counts.wrong / counts.total,
    open: open / counts.total,
  }
}
