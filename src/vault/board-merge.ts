import {
  EDGE_EXTRA_KEYS,
  EXTRA_KEYS,
  NODE_CONTENT,
  freshId,
  whole,
  type Board,
  type BoardEdge,
  type BoardNode,
  type BoardSide,
  type FreeArrow,
} from './board-format'

// Joining a board changed in two places (another device through the Drive, another tab) with the
// version both started from. Each object has an id, so the join goes object by object and field by
// field: what only one side changed comes in without asking; the same change on both sides comes
// in once; a field both sides changed differently keeps mine. Where that clash is only about
// where the object is (a note dragged or resized on both devices, a loose arrow moved on both),
// mine stays and nothing else comes in: a note moved twice is still one note. Where any field of
// what the object says or looks like clashed (text, colour, type, file, link, label, ends…), a
// copy of theirs goes beside it with a new id, so nothing either side wrote is lost. Pure: the
// same three versions always give the same board, the ids of the copies included.

/** How far a copy of their version sits from mine, right and down. */
const COPY_OFFSET = 40

/** An object as a list of fields that are joined one by one. */
type Fields = Map<string, unknown>

/** JSON with keys sorted and undefined left out, so equal values read equal in any key order. */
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

function fieldsKey(fields: Fields): string {
  const entries = [...fields.entries()].filter(([, value]) => value !== undefined)
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return stable(entries)
}

function addRecord(fields: Fields, prefix: string, record: Record<string, unknown> | undefined) {
  for (const [key, value] of Object.entries(record ?? {})) fields.set(`${prefix}${key}`, value)
}

/** The fields under `prefix`, as an object (unknown keys such as `__proto__` stay plain data). */
function recordOf(fields: Fields, prefix: string): Record<string, unknown> {
  const entries: [string, unknown][] = []
  for (const [key, value] of fields) {
    if (key.startsWith(prefix) && value !== undefined)
      entries.push([key.slice(prefix.length), value])
  }
  return Object.fromEntries(entries)
}

/** Sets the defined fields of `keys` on `target`, in that order. */
function assignDefined(
  target: Record<string, unknown>,
  fields: Fields,
  keys: readonly string[],
  prefix = '',
): void {
  for (const key of keys) {
    const value = fields.get(`${prefix}${key}`)
    if (value !== undefined) target[key] = value
  }
}

/** The `iztu` field rebuilt from its fields; undefined when nothing is in it. */
function extraOf(fields: Fields, keys: readonly string[]): Record<string, unknown> | undefined {
  const extra: Record<string, unknown> = {}
  assignDefined(extra, fields, keys, 'iztu:')
  const rest = recordOf(fields, 'iztu.rest:')
  if (Object.keys(extra).length === 0 && Object.keys(rest).length === 0) return undefined
  return { ...extra, rest }
}

function addExtra(
  fields: Fields,
  extra: Record<string, unknown> | undefined,
  keys: readonly string[],
) {
  if (extra === undefined) return
  for (const key of keys) fields.set(`iztu:${key}`, extra[key])
  addRecord(fields, 'iztu.rest:', extra['rest'] as Record<string, unknown> | undefined)
}

/** What a kind of object needs for the join. */
interface Kind<T extends { id: string }> {
  fields(item: T): Fields
  build(id: string, fields: Fields): T
  /**
   * Whether the field `key`, with these two values, only says where the object is: a clash there
   * keeps mine without a copy.
   */
  placement(key: string, mine: unknown, theirs: unknown): boolean
  /** Their version of `item` as a copy beside mine, under `id`. */
  copy(item: T, id: string): T
}

const NODES: Kind<BoardNode> = {
  fields(node) {
    const record = node as unknown as Record<string, unknown>
    const fields: Fields = new Map()
    // What the object shows goes with its type: a type changed on one side and a text on the
    // other must not mix into an object of one type with the fields of another.
    const content: Record<string, unknown> = { type: node.type }
    for (const key of NODE_CONTENT[node.type]) content[key] = record[key]
    fields.set('content', content)
    fields.set('position', { x: whole(node.x), y: whole(node.y) })
    fields.set('size', { width: whole(node.width), height: whole(node.height) })
    fields.set('color', node.color)
    addExtra(fields, node.iztu as Record<string, unknown> | undefined, EXTRA_KEYS)
    addRecord(fields, 'rest:', node.rest)
    return fields
  },
  build(id, fields) {
    const content = fields.get('content') as Record<string, unknown>
    const node: Record<string, unknown> = { id }
    for (const [key, value] of Object.entries(content)) if (value !== undefined) node[key] = value
    Object.assign(node, fields.get('position'), fields.get('size'))
    assignDefined(node, fields, ['color'])
    const extra = extraOf(fields, EXTRA_KEYS)
    if (extra !== undefined) node['iztu'] = extra
    node['rest'] = recordOf(fields, 'rest:')
    // Built from the fields of two valid nodes of the same type (the type goes with its content).
    return node as unknown as BoardNode
  },
  placement(key) {
    return key === 'position' || key === 'size'
  },
  copy(node, id) {
    return { ...node, id, x: node.x + COPY_OFFSET, y: node.y + COPY_OFFSET }
  },
}

const EDGE_FIELDS = ['fromEnd', 'toEnd', 'color', 'label'] as const

const EDGES: Kind<BoardEdge> = {
  fields(edge) {
    const fields: Fields = new Map()
    // An end is the object and the side together: moving it to another object and turning it on
    // the old one do not mix.
    fields.set('from', { node: edge.fromNode, side: edge.fromSide })
    fields.set('to', { node: edge.toNode, side: edge.toSide })
    for (const key of EDGE_FIELDS) fields.set(key, edge[key])
    addExtra(fields, edge.iztu, EDGE_EXTRA_KEYS)
    addRecord(fields, 'rest:', edge.rest)
    return fields
  },
  build(id, fields) {
    const from = fields.get('from') as { node: string; side?: BoardSide }
    const to = fields.get('to') as { node: string; side?: BoardSide }
    const edge: Record<string, unknown> = { id, fromNode: from.node }
    if (from.side !== undefined) edge['fromSide'] = from.side
    assignDefined(edge, fields, ['fromEnd'])
    edge['toNode'] = to.node
    if (to.side !== undefined) edge['toSide'] = to.side
    assignDefined(edge, fields, ['toEnd', 'color', 'label'])
    const extra = extraOf(fields, EDGE_EXTRA_KEYS)
    if (extra !== undefined) edge['iztu'] = extra
    edge['rest'] = recordOf(fields, 'rest:')
    return edge as unknown as BoardEdge
  },
  // An arrow between objects has no place of its own: its ends say which objects it joins.
  placement() {
    return false
  },
  copy(edge, id) {
    return { ...edge, id }
  },
}

type End = FreeArrow['from']

function endOf(end: End): End {
  return 'node' in end ? end : { x: whole(end.x), y: whole(end.y) }
}

function isPoint(end: unknown): boolean {
  return typeof end === 'object' && end !== null && !('node' in end)
}

function shifted(end: End): End {
  return 'node' in end ? end : { x: end.x + COPY_OFFSET, y: end.y + COPY_OFFSET }
}

const ARROW_FIELDS = ['fromEnd', 'toEnd', 'color', 'label', 'route', 'dash'] as const

const ARROWS: Kind<FreeArrow> = {
  fields(arrow) {
    const fields: Fields = new Map()
    fields.set('from', endOf(arrow.from))
    fields.set('to', endOf(arrow.to))
    for (const key of ARROW_FIELDS) fields.set(key, arrow[key])
    addRecord(fields, 'rest:', arrow.rest)
    return fields
  },
  build(id, fields) {
    const arrow: Record<string, unknown> = { id, from: fields.get('from'), to: fields.get('to') }
    assignDefined(arrow, fields, ARROW_FIELDS)
    const rest = recordOf(fields, 'rest:')
    if (Object.keys(rest).length > 0) arrow['rest'] = rest
    return arrow as unknown as FreeArrow
  },
  // An end is only a place when it is a point on both sides; tied to an object on either side,
  // it says what the arrow joins.
  placement(key, mine, theirs) {
    return (key === 'from' || key === 'to') && isPoint(mine) && isPoint(theirs)
  },
  copy(arrow, id) {
    return { ...arrow, id, from: shifted(arrow.from), to: shifted(arrow.to) }
  },
}

function same<T extends { id: string }>(kind: Kind<T>, a: T, b: T): boolean {
  return fieldsKey(kind.fields(a)) === fieldsKey(kind.fields(b))
}

/**
 * Joins one object present on both sides, field by field. `base` is undefined when both sides
 * added it: then every field they disagree on counts as changed on both. `conflict` is true only
 * when a field other than the object's place clashed: that is when a copy of theirs is needed.
 */
function joinObject<T extends { id: string }>(
  kind: Kind<T>,
  base: T | undefined,
  mine: T,
  theirs: T,
): { item: T; conflict: boolean } {
  const fromMine = kind.fields(mine)
  const fromTheirs = kind.fields(theirs)
  const fromBase = base === undefined ? undefined : kind.fields(base)
  const keys = new Set([...fromMine.keys(), ...fromTheirs.keys(), ...(fromBase?.keys() ?? [])])
  const joined: Fields = new Map()
  let conflict = false
  for (const key of keys) {
    const mineValue = fromMine.get(key)
    const theirValue = fromTheirs.get(key)
    const mineKey = stable(mineValue)
    const theirKey = stable(theirValue)
    if (mineKey === theirKey) {
      joined.set(key, mineValue)
    } else if (fromBase !== undefined && mineKey === stable(fromBase.get(key))) {
      joined.set(key, theirValue)
    } else if (fromBase !== undefined && theirKey === stable(fromBase.get(key))) {
      joined.set(key, mineValue)
    } else {
      if (!kind.placement(key, mineValue, theirValue)) conflict = true
      joined.set(key, mineValue)
    }
  }
  const key = fieldsKey(joined)
  if (key === fieldsKey(fromMine)) return { item: mine, conflict }
  if (key === fieldsKey(fromTheirs)) return { item: theirs, conflict }
  return { item: kind.build(mine.id, joined), conflict }
}

function byId<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]))
}

/**
 * Joins one list of objects. The order is mine; a copy of their version sits right after mine;
 * what is only in theirs (new there, or deleted here but changed there) goes at the end in their
 * order. An object one side deleted is deleted unless the other side changed it.
 */
function joinList<T extends { id: string }>(
  kind: Kind<T>,
  base: readonly T[],
  mine: readonly T[],
  theirs: readonly T[],
  taken: Set<string>,
  doubled: string[],
): T[] {
  const baseById = byId(base)
  const theirsById = byId(theirs)
  const mineIds = new Set(mine.map((item) => item.id))
  const joined: T[] = []
  for (const item of mine) {
    const original = baseById.get(item.id)
    const theirVersion = theirsById.get(item.id)
    if (theirVersion === undefined) {
      // Deleted there: gone, unless I changed it. Not in the base either: new here.
      if (original === undefined || !same(kind, item, original)) joined.push(item)
      continue
    }
    const { item: result, conflict } = joinObject(kind, original, item, theirVersion)
    joined.push(result)
    if (conflict) {
      const id = freshId(`copy:${item.id}:${fieldsKey(kind.fields(theirVersion))}`, taken)
      joined.push(kind.copy(theirVersion, id))
      doubled.push(id)
    }
  }
  for (const item of theirs) {
    if (mineIds.has(item.id)) continue
    const original = baseById.get(item.id)
    // Deleted here: gone, unless they changed it. Not in the base either: new there.
    if (original === undefined || !same(kind, item, original)) joined.push(item)
  }
  return joined
}

/** The point of `node` an end on `side` touches (its centre without a side). */
function pointOf(node: BoardNode, side: BoardSide | undefined): { x: number; y: number } {
  const x = whole(node.x)
  const y = whole(node.y)
  const width = whole(node.width)
  const height = whole(node.height)
  switch (side) {
    case 'top':
      return { x: whole(x + width / 2), y }
    case 'right':
      return { x: x + width, y: whole(y + height / 2) }
    case 'bottom':
      return { x: whole(x + width / 2), y: y + height }
    case 'left':
      return { x, y: whole(y + height / 2) }
    default:
      return { x: whole(x + width / 2), y: whole(y + height / 2) }
  }
}

/**
 * Loose arrows whose object is gone keep that end where the object last was (in mine, else in
 * theirs, else in the base). An end whose object is nowhere cannot be placed: the arrow goes.
 */
function loosen(arrows: readonly FreeArrow[], kept: ReadonlySet<string>, versions: Board[]) {
  const known = versions.map((version) => byId(version.nodes))
  const place = (end: End): End | null => {
    if (!('node' in end) || kept.has(end.node)) return end
    for (const nodes of known) {
      const node = nodes.get(end.node)
      if (node !== undefined) return pointOf(node, end.side)
    }
    return null
  }
  const result: FreeArrow[] = []
  for (const arrow of arrows) {
    const from = place(arrow.from)
    const to = place(arrow.to)
    if (from === null || to === null) continue
    result.push(from === arrow.from && to === arrow.to ? arrow : { ...arrow, from, to })
  }
  return result
}

function own(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

/** The unknown fields of the top of the file, key by key; where both sides differ, mine. */
function joinRest(
  base: Record<string, unknown>,
  mine: Record<string, unknown>,
  theirs: Record<string, unknown>,
): Record<string, unknown> {
  const keys = new Set([...Object.keys(mine), ...Object.keys(theirs), ...Object.keys(base)])
  const entries: [string, unknown][] = []
  for (const key of keys) {
    const mineValue = own(mine, key)
    const theirValue = own(theirs, key)
    const mineChanged = stable(mineValue) !== stable(own(base, key))
    const value = mineChanged ? mineValue : theirValue
    if (value !== undefined) entries.push([key, value])
  }
  return Object.fromEntries(entries)
}

/**
 * Joins `mine` and `theirs`, both changed from `base`. `doubled` lists the ids of the copies of
 * their version put beside mine where both changed the same field of the same object, and that
 * field was not only its place (the screen marks them; the count goes in the message). Where only
 * the place clashed (position and size of an object, points of a loose arrow), mine stays and
 * nothing is doubled. Arrows to an object that is gone go with it; a loose arrow keeps that end
 * where the object last was.
 */
export function mergeBoards(
  base: Board,
  mine: Board,
  theirs: Board,
): { board: Board; doubled: string[] } {
  const taken = new Set<string>()
  for (const version of [base, mine, theirs]) {
    for (const item of [...version.nodes, ...version.edges, ...version.arrows]) taken.add(item.id)
  }
  const doubled: string[] = []
  const nodes = joinList(NODES, base.nodes, mine.nodes, theirs.nodes, taken, doubled)
  const nodeIds = new Set(nodes.map((node) => node.id))
  const edges = joinList(EDGES, base.edges, mine.edges, theirs.edges, taken, doubled).filter(
    (edge) => nodeIds.has(edge.fromNode) && nodeIds.has(edge.toNode),
  )
  const arrows = loosen(
    joinList(ARROWS, base.arrows, mine.arrows, theirs.arrows, taken, doubled),
    nodeIds,
    [mine, theirs, base],
  )
  const board: Board = { nodes, edges, arrows, rest: joinRest(base.rest, mine.rest, theirs.rest) }
  if (mine.bom === true) board.bom = true
  const kept = new Set([...nodes, ...edges, ...arrows].map((item) => item.id))
  return { board, doubled: doubled.filter((id) => kept.has(id)) }
}
