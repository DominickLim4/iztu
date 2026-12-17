// The counts the round trip between versions compares (layer B, see round-trip.ts): for each
// method of the index of v0.30.0, a few numbers taken from its answer. The current code answers
// through the modules' queries, v0.30.0 through its methods; the answers have the same shape, so
// both sides count them with this file, which imports nothing and is copied beside the old reader
// into the tag's worktree.
//
// A count that differs is a vault the older version reads differently from the current one: find
// out why before changing anything here.

export type Counts = Record<string, number>

/** One question asked of the index: the method of v0.30.0, its arguments and the counts. */
export interface Question {
  method: string
  args: unknown[]
  counts: Counts
}

/** What the current code wrote, for the old reader (manifest.json beside the vault's copy). */
export interface Manifest {
  about: string
  appVersion: string
  tag: string
  now: string
  timeZone: string
  vaultId: string
  device: string
  /**
   * The `ext` lines, between events of `device` in one log file: a module's, written raw, and a
   * plugin's (plugin.<id>.<name>) right after it, written by the log's writer.
   */
  exts: { path: string; line: number; text: string }[]
  /** What the current code reads in the log, the `ext` lines among them. */
  log: { events: number; byType: Record<string, number> }
  navigation: unknown
  home: unknown
  themes: string[]
  questions: Question[]
}

type Item = Record<string, unknown>

function list(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${what}: not a list`)
  return value as unknown[]
}

function item(value: unknown, what: string): Item {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${what}: not an object`)
  }
  return value as Item
}

function number(value: unknown, what: string): number {
  if (typeof value !== 'number') throw new Error(`${what}: not a number`)
  return value
}

function sum(items: unknown[], key: string, what: string): number {
  return items.reduce<number>(
    (total, entry) => total + number(item(entry, what)[key], `${what}.${key}`),
    0,
  )
}

function lengths(items: unknown[], key: string, what: string): number {
  return items.reduce<number>(
    (total, entry) => total + list(item(entry, what)[key], `${what}.${key}`).length,
    0,
  )
}

/** How many items have each value of `key`, as `<key>:<value>`. */
function byValue(items: unknown[], key: string, what: string): Counts {
  const counts: Counts = {}
  for (const entry of items) {
    const name = `${key}:${String(item(entry, what)[key])}`
    counts[name] = (counts[name] ?? 0) + 1
  }
  return counts
}

/** Every number of a flat object, named `<prefix>.<key>`. */
function numbers(value: unknown, prefix: string): Counts {
  const counts: Counts = {}
  for (const [key, entry] of Object.entries(item(value, prefix))) {
    if (typeof entry === 'number') counts[`${prefix}.${key}`] = entry
  }
  return counts
}

const COUNTERS: Readonly<Record<string, (answer: unknown) => Counts>> = {
  tree: (answer) => {
    const entries = list(answer, 'tree')
    return { entries: entries.length, ...byValue(entries, 'kind', 'tree') }
  },
  notes: (answer) => ({ notes: list(answer, 'notes').length }),
  search: (answer) => ({ results: list(answer, 'search').length }),
  catalog: (answer) => {
    const items = list(answer, 'catalog')
    return { items: items.length, ...byValue(items, 'kind', 'catalog') }
  },
  tasks: (answer) => {
    const tasks = list(answer, 'tasks')
    return { tasks: tasks.length, ...byValue(tasks, 'checked', 'tasks') }
  },
  problems: (answer) => {
    const problems = list(answer, 'problems')
    return {
      problems: problems.length,
      solutions: lengths(problems, 'solutions', 'problems'),
      attempts: sum(problems, 'attempts', 'problems'),
      ...byValue(problems, 'status', 'problems'),
    }
  },
  patterns: (answer) => {
    const report = item(answer, 'patterns')
    return {
      tried: number(report['tried'], 'patterns.tried'),
      patterns: list(report['patterns'], 'patterns.patterns').length,
    }
  },
  courses: (answer) => {
    const courses = list(answer, 'courses')
    return {
      courses: courses.length,
      lessons: lengths(courses, 'lessons', 'courses'),
      done: sum(courses, 'done', 'courses'),
      total: sum(courses, 'total', 'courses'),
    }
  },
  marks: (answer) => {
    const marks = list(answer, 'marks')
    return { marks: marks.length, ...byValue(marks, 'color', 'marks') }
  },
  reviewQueue: (answer) => {
    const queue = item(answer, 'reviewQueue')
    return {
      ...numbers(queue['counts'], 'counts'),
      due: list(queue['due'], 'reviewQueue.due').length,
      fresh: list(queue['fresh'], 'reviewQueue.fresh').length,
      broken: list(queue['broken'], 'reviewQueue.broken').length,
      duplicates: list(queue['duplicates'], 'reviewQueue.duplicates').length,
      skipped: list(queue['skipped'], 'reviewQueue.skipped').length,
    }
  },
  tracks: (answer) => {
    const tracks = list(answer, 'tracks')
    // A roadmap's blocks take their marks by hand (`roadmap-node` events); done and total count
    // its items.
    const nodes = tracks.flatMap((track) => list(item(track, 'tracks')['nodes'], 'tracks.nodes'))
    return {
      tracks: tracks.length,
      total: sum(tracks, 'total', 'tracks'),
      done: sum(tracks, 'done', 'tracks'),
      nodes: nodes.length,
      ...byValue(nodes, 'status', 'tracks.nodes'),
    }
  },
  activity: (answer) => {
    const activity = item(answer, 'activity')
    const totals = item(activity['totals'], 'activity.totals')
    return {
      days: list(activity['days'], 'activity.days').length,
      ...numbers(activity['streak'], 'streak'),
      ...numbers(totals['all'], 'all'),
      ...numbers(totals['week'], 'week'),
      ...numbers(totals['today'], 'today'),
    }
  },
  decks: (answer) => {
    const decks = list(item(answer, 'decks')['decks'], 'decks.decks')
    return {
      decks: decks.length,
      cards: sum(decks, 'cards', 'decks'),
      due: sum(decks, 'due', 'decks'),
      fresh: sum(decks, 'fresh', 'decks'),
      mastered: sum(decks, 'mastered', 'decks'),
    }
  },
  deck: (answer) => {
    const deck = item(answer, 'deck')
    return {
      cards: number(deck['cards'], 'deck.cards'),
      due: number(deck['due'], 'deck.due'),
      fresh: number(deck['fresh'], 'deck.fresh'),
      mastered: number(deck['mastered'], 'deck.mastered'),
      broken: number(deck['broken'], 'deck.broken'),
    }
  },
  profile: (answer) => {
    const profile = item(answer, 'profile')
    const level = item(profile['level'], 'profile.level')
    return {
      ...numbers(profile['totals'], 'totals'),
      ...numbers(profile['pointsByRule'], 'points'),
      level: number(level['level'], 'profile.level.level'),
      badges: list(profile['badges'], 'profile.badges').length,
    }
  },
  profileHistory: (answer) => {
    const page = item(answer, 'profileHistory')
    return {
      total: number(page['total'], 'profileHistory.total'),
      days: list(page['days'], 'profileHistory.days').length,
    }
  },
  readings: (answer) => {
    const readings = list(answer, 'readings')
    return { readings: readings.length, ...byValue(readings, 'status', 'readings') }
  },
  health: (answer) => {
    const report = item(answer, 'health')
    const counts: Counts = { total: number(report['total'], 'health.total') }
    for (const group of list(report['groups'], 'health.groups')) {
      const entry = item(group, 'health.groups')
      counts[String(entry['kind'])] = number(entry['count'], 'health.groups.count')
    }
    return counts
  },
  questions: (answer) => {
    const topics = list(item(answer, 'questions')['topics'], 'questions.topics')
    return {
      topics: topics.length,
      questions: sum(topics, 'total', 'questions.topics'),
      answered: sum(topics, 'answered', 'questions.topics'),
      right: sum(topics, 'right', 'questions.topics'),
      wrong: sum(topics, 'wrong', 'questions.topics'),
    }
  },
}

/** The counts of the answer `method` gave. */
export function countAnswer(method: string, answer: unknown): Counts {
  const counter = Object.hasOwn(COUNTERS, method) ? COUNTERS[method] : undefined
  if (counter === undefined) throw new Error(`no counts for the method ${method}`)
  return counter(answer)
}

/** A question's name in a test's title. */
export function questionLabel(question: { method: string; args: unknown[] }): string {
  return `${question.method}(${question.args.map((arg) => JSON.stringify(arg)).join(', ')})`
}
