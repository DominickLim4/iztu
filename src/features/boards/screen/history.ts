import type { Board, BoardEdge, BoardNode, FreeArrow } from '@/vault/board-format'

// Undo and redo of a board, kept apart from the canvas so their rules can be tested on their own.
// A step is what one gesture changed (a drag, a resize, a paste, a delete), or the letters typed in
// one object until a pause of a second. A step does not keep two pictures of the board: it keeps
// the objects it changed, as they were and as it left them. So a step goes back and forth on a
// board that has changed since in other ways (a change from another device joined while editing,
// the file read again): undoing puts back only the objects of the step that are still as it left
// them; an object someone else changed, deleted or pointed an arrow at since is left as it is. What
// came from another device is never undone here.

/** Steps kept to undo; older ones are forgotten. */
export const HISTORY_LIMIT = 200
/** Letters typed in one object belong to one step until they pause this long. */
export const TYPING_PAUSE_MS = 1000

interface Entry<T> {
  id: string
  /** The object before the step; null: the step made it. */
  before: T | null
  /** The object as the step left it; null: the step took it away. */
  after: T | null
  /** Where it was in its list before the step, and after it. */
  beforeAt: number
  afterAt: number
}

interface Patch {
  nodes: Entry<BoardNode>[]
  edges: Entry<BoardEdge>[]
  arrows: Entry<FreeArrow>[]
  /** The order of the objects before and after, when the step changed it (front, back). */
  order: { before: string[]; after: string[] } | null
}

interface Step {
  patch: Patch
  /** Steps of the same group close together in time are one (typing in one object). */
  group: string | null
  /** When the step was last added to. */
  at: number
}

export interface History {
  readonly back: readonly Step[]
  readonly forward: readonly Step[]
}

export const EMPTY_HISTORY: History = { back: [], forward: [] }

export interface RecordOptions {
  /** Now, in milliseconds. */
  at: number
  /** Changes of one group within TYPING_PAUSE_MS of each other make one step. */
  group?: string
}

export function canUndo(history: History): boolean {
  return history.back.length > 0
}

export function canRedo(history: History): boolean {
  return history.forward.length > 0
}

// ---- comparing objects ---------------------------------------------------------------------

/** JSON with keys sorted: two objects with the same fields read the same in any key order. */
function stable(value: unknown): string {
  if (value === undefined) return '~'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stable(record[key])}`).join(',')}}`
}

/** The same object: the very one, or one with the same fields (a join builds objects anew). */
function same<T>(a: T | null, b: T | null): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  return stable(a) === stable(b)
}

// ---- making a patch ------------------------------------------------------------------------

function entries<T extends { id: string }>(before: readonly T[], after: readonly T[]): Entry<T>[] {
  const was = new Map<string, number>()
  before.forEach((item, at) => was.set(item.id, at))
  const out: Entry<T>[] = []
  const seen = new Set<string>()
  after.forEach((item, at) => {
    seen.add(item.id)
    const index = was.get(item.id)
    const old = index === undefined ? null : (before[index] ?? null)
    if (old === item) return
    out.push({ id: item.id, before: old, after: item, beforeAt: index ?? at, afterAt: at })
  })
  before.forEach((item, at) => {
    if (seen.has(item.id)) return
    out.push({ id: item.id, before: item, after: null, beforeAt: at, afterAt: at })
  })
  // An object rebuilt with the same fields did not change.
  return out.filter((entry) => !(entry.before !== null && same(entry.before, entry.after)))
}

/** The ids both lists have, in the order of `list`. */
function common(list: readonly BoardNode[], other: ReadonlySet<string>): string[] {
  return list.filter((node) => other.has(node.id)).map((node) => node.id)
}

function orderChange(before: Board, after: Board): Patch['order'] {
  const inBefore = new Set(before.nodes.map((node) => node.id))
  const inAfter = new Set(after.nodes.map((node) => node.id))
  const was = common(before.nodes, inAfter)
  const is = common(after.nodes, inBefore)
  if (was.every((id, at) => is[at] === id)) return null
  return { before: before.nodes.map((node) => node.id), after: after.nodes.map((node) => node.id) }
}

function diff(before: Board, after: Board): Patch {
  return {
    nodes: entries(before.nodes, after.nodes),
    edges: entries(before.edges, after.edges),
    arrows: entries(before.arrows, after.arrows),
    order: orderChange(before, after),
  }
}

function isEmpty(patch: Patch): boolean {
  return (
    patch.nodes.length === 0 &&
    patch.edges.length === 0 &&
    patch.arrows.length === 0 &&
    patch.order === null
  )
}

/** Two patches in a row as one: each object from how the first found it to how the second left it. */
function joinEntries<T>(first: Entry<T>[], second: Entry<T>[]): Entry<T>[] {
  const byId = new Map(first.map((entry) => [entry.id, entry]))
  for (const entry of second) {
    const earlier = byId.get(entry.id)
    byId.set(
      entry.id,
      earlier === undefined
        ? entry
        : { ...entry, before: earlier.before, beforeAt: earlier.beforeAt },
    )
  }
  return [...byId.values()].filter((entry) => !same(entry.before, entry.after))
}

function joinPatches(first: Patch, second: Patch): Patch {
  return {
    nodes: joinEntries(first.nodes, second.nodes),
    edges: joinEntries(first.edges, second.edges),
    arrows: joinEntries(first.arrows, second.arrows),
    order: first.order ?? second.order,
  }
}

// ---- recording -----------------------------------------------------------------------------

/**
 * The history with the change from `before` to `after` added as a step (or added to the last step,
 * for a change of the same group soon after it). A change that changes nothing adds nothing.
 */
export function record(
  history: History,
  before: Board,
  after: Board,
  options: RecordOptions,
): History {
  if (before === after) return history
  const patch = diff(before, after)
  if (isEmpty(patch)) return history
  const group = options.group ?? null
  const last = history.back.at(-1)
  if (
    group !== null &&
    last?.group === group &&
    options.at - last.at <= TYPING_PAUSE_MS &&
    last.patch.order === null &&
    patch.order === null
  ) {
    const joined: Step = { patch: joinPatches(last.patch, patch), group, at: options.at }
    return {
      back: isEmpty(joined.patch)
        ? history.back.slice(0, -1)
        : [...history.back.slice(0, -1), joined],
      forward: [],
    }
  }
  const back = [...history.back, { patch, group, at: options.at }]
  return { back: back.length > HISTORY_LIMIT ? back.slice(-HISTORY_LIMIT) : back, forward: [] }
}

// ---- applying a step -----------------------------------------------------------------------

type Direction = 'back' | 'forward'

interface Applied {
  board: Board
  /** Whether anything of the step was put on the board. */
  changed: boolean
}

/** One list of the board with the step's entries applied where they still fit. */
function applyList<T extends { id: string }>(
  list: readonly T[],
  patch: readonly Entry<T>[],
  direction: Direction,
  keep: (item: T) => boolean,
): { list: T[]; changed: boolean } {
  if (patch.length === 0) return { list: [...list], changed: false }
  const out = [...list]
  let changed = false
  const indexOf = (id: string) => out.findIndex((item) => item.id === id)
  const inserts: { at: number; item: T }[] = []
  for (const entry of patch) {
    const expected = direction === 'back' ? entry.after : entry.before
    const target = direction === 'back' ? entry.before : entry.after
    const at = indexOf(entry.id)
    const current = at === -1 ? null : (out[at] ?? null)
    // Changed since by someone else (or never there): left as it is.
    if (!same(current, expected)) continue
    if (target === null) {
      if (current !== null && keep(current)) continue
      out.splice(at, 1)
    } else if (at === -1) {
      inserts.push({ at: direction === 'back' ? entry.beforeAt : entry.afterAt, item: target })
    } else {
      out[at] = target
    }
    changed = true
  }
  inserts.sort((a, b) => a.at - b.at)
  for (const insert of inserts) out.splice(Math.min(insert.at, out.length), 0, insert.item)
  return { list: out, changed }
}

/**
 * The order the step left (or found): the objects it names take, among themselves, the places
 * they hold now in that order; objects it does not know (added by another device) keep theirs.
 */
function applyOrder(
  nodes: BoardNode[],
  wanted: readonly string[],
): { list: BoardNode[]; changed: boolean } {
  const rank = new Map(wanted.map((id, at) => [id, at]))
  const slots: number[] = []
  nodes.forEach((node, at) => {
    if (rank.has(node.id)) slots.push(at)
  })
  const moving = slots
    .flatMap((at) => nodes.slice(at, at + 1))
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  const out = [...nodes]
  let changed = false
  slots.forEach((at, index) => {
    const node = moving[index]
    if (node === undefined) return
    if (out[at] !== node) changed = true
    out[at] = node
  })
  return { list: out, changed }
}

function apply(board: Board, patch: Patch, direction: Direction): Applied {
  const edges = applyList(board.edges, patch.edges, direction, () => false)
  const arrows = applyList(board.arrows, patch.arrows, direction, () => false)
  // An object an arrow points to stays: taking it away would leave the arrow pointing nowhere.
  const pointed = new Set<string>()
  for (const edge of edges.list) {
    pointed.add(edge.fromNode)
    pointed.add(edge.toNode)
  }
  for (const loose of arrows.list) {
    if ('node' in loose.from) pointed.add(loose.from.node)
    if ('node' in loose.to) pointed.add(loose.to.node)
  }
  const nodes = applyList(board.nodes, patch.nodes, direction, (node) => pointed.has(node.id))
  let list = nodes.list
  let ordered = false
  if (patch.order !== null) {
    const result = applyOrder(list, direction === 'back' ? patch.order.before : patch.order.after)
    list = result.list
    ordered = result.changed
  }
  // An arrow whose object is not there (taken away by another device) is not put back.
  const ids = new Set(list.map((node) => node.id))
  const reaches = (end: FreeArrow['from']) => !('node' in end) || ids.has(end.node)
  const keptEdges = edges.list.filter((edge) => ids.has(edge.fromNode) && ids.has(edge.toNode))
  const keptArrows = arrows.list.filter((loose) => reaches(loose.from) && reaches(loose.to))
  const changed = edges.changed || arrows.changed || nodes.changed || ordered
  return {
    board: changed ? { ...board, nodes: list, edges: keptEdges, arrows: keptArrows } : board,
    changed,
  }
}

/**
 * Undoes the last step that still applies to `current`, skipping (and forgetting) steps whose
 * objects were all changed elsewhere since. `board` is null when nothing could be undone; the
 * history returned has the skipped steps taken out either way.
 */
export function undo(history: History, current: Board): { history: History; board: Board | null } {
  const back = [...history.back]
  for (let step = back.pop(); step !== undefined; step = back.pop()) {
    const applied = apply(current, step.patch, 'back')
    if (applied.changed) {
      return { history: { back, forward: [...history.forward, step] }, board: applied.board }
    }
  }
  return { history: { back, forward: history.forward }, board: null }
}

/** Redoes the last step undone, as `undo` does it, the other way. */
export function redo(history: History, current: Board): { history: History; board: Board | null } {
  const forward = [...history.forward]
  for (let step = forward.pop(); step !== undefined; step = forward.pop()) {
    const applied = apply(current, step.patch, 'forward')
    if (applied.changed) {
      return { history: { back: [...history.back, step], forward }, board: applied.board }
    }
  }
  return { history: { back: history.back, forward }, board: null }
}
