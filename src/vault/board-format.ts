import { z } from 'zod'
import type { VaultPath } from '@/platform/types'

// Boards are files in JSON Canvas 1.0 (`.canvas`), the open format of Obsidian's canvases, so the
// same board opens in both. What only the Iztu draws (the kind of an object, loose arrows, locks)
// goes in fields named `iztu`, which other apps ignore. Every file read is untrusted input (it may
// come from the Drive, from Obsidian or from another machine): reading never throws on a bad file,
// never writes, checks every field it draws, and keeps every field it does not know so that
// writing gives it back. The text written is stable: the layout Obsidian writes (one object per
// line, tabs), known keys in a fixed order, unknown keys after them in the order they came.

export const BOARD_EXTENSION = '.canvas'
export const BOARDS_DIR = 'boards'
/** A larger file is not read; more objects (nodes, arrows and loose arrows together) are refused. */
export const BOARD_LIMITS: { readonly bytes: number; readonly objects: number } = {
  bytes: 20 * 1024 * 1024,
  objects: 10_000,
}
/** Deeper nesting is refused before parsing: no reader (ours or a browser's) runs out of stack. */
const MAX_DEPTH = 64
const MAX_ID_LENGTH = 256
const MAX_COORDINATE = 1_000_000_000

export type BoardColor = '1' | '2' | '3' | '4' | '5' | '6' | `#${string}`
export type BoardSide = 'top' | 'right' | 'bottom' | 'left'
export type BoardEnd = 'none' | 'arrow'

/**
 * What the Iztu adds to an object; Obsidian ignores it. `rest`: unknown fields, kept. A text node
 * without a kind is a card (as Obsidian draws it); `kind: 'text'` is free text, with no card.
 */
export interface NodeExtra {
  kind?: 'sticky' | 'text' | 'shape' | 'code' | 'ink'
  shape?: 'rect' | 'round' | 'ellipse' | 'diamond' | 'parallelogram'
  size?: 's' | 'm' | 'l'
  locked?: boolean
  language?: string
  /** x, y and pressure in threes, relative to the object. */
  ink?: { tool: 'pen' | 'marker'; width: number; points: number[] }
  rest: Record<string, unknown>
}

interface NodeBase {
  id: string
  x: number
  y: number
  width: number
  height: number
  color?: BoardColor
  iztu?: NodeExtra
  /** Fields this app does not know, or knows but could not read: written back as they came. */
  rest: Record<string, unknown>
}

export type BoardNode =
  | (NodeBase & { type: 'text'; text: string })
  | (NodeBase & { type: 'file'; file: string; subpath?: string })
  | (NodeBase & { type: 'link'; url: string })
  | (NodeBase & {
      type: 'group'
      label?: string
      background?: string
      backgroundStyle?: 'cover' | 'ratio' | 'repeat'
    })

export interface BoardEdge {
  id: string
  fromNode: string
  fromSide?: BoardSide
  fromEnd?: BoardEnd
  toNode: string
  toSide?: BoardSide
  toEnd?: BoardEnd
  color?: BoardColor
  label?: string
  iztu?: { route?: 'straight' | 'curve' | 'elbow'; dash?: boolean; rest: Record<string, unknown> }
  rest: Record<string, unknown>
}

/** An arrow with one end (or both) at an empty point: only the Iztu draws it (`iztu.arrows`). */
export interface FreeArrow {
  id: string
  from: { node: string; side?: BoardSide } | { x: number; y: number }
  to: { node: string; side?: BoardSide } | { x: number; y: number }
  fromEnd?: BoardEnd
  toEnd?: BoardEnd
  color?: BoardColor
  label?: string
  route?: 'straight' | 'curve' | 'elbow'
  dash?: boolean
  /** Fields of a later version of the Iztu, kept. Absent on an arrow the app has just made. */
  rest?: Record<string, unknown>
}

export interface Board {
  /** Back to front: the first is drawn under the others. */
  nodes: BoardNode[]
  edges: BoardEdge[]
  arrows: FreeArrow[]
  /**
   * Fields of the top of the file this app does not know, in the order they came. Under `nodes`,
   * `edges` and `iztu` it keeps what this app read there but does not draw (an arrow to an object
   * that does not exist, an object of an unknown kind, fields of a later version), which writing
   * puts back where it came from.
   */
  rest: Record<string, unknown>
  /** The file began with a byte order mark; writing keeps it. */
  bom?: boolean
}

/**
 * Why a text is not a board this app opens:
 * - not-json: not JSON;
 * - not-canvas: JSON, but not a canvas (not an object, `nodes` or `edges` not a list, or an
 *   object with none of the fields of a canvas);
 * - too-large: over BOARD_LIMITS.bytes, or nested deeper than any canvas is;
 * - too-many: more objects than BOARD_LIMITS.objects.
 */
export type BoardProblem = 'not-json' | 'not-canvas' | 'too-large' | 'too-many'

export function isBoardPath(path: VaultPath): boolean {
  return path.toLowerCase().endsWith(BOARD_EXTENSION)
}

// ---- the fields of each object, in the order they are written ------------------------------

type NodeType = BoardNode['type']

const NODE_TYPES: ReadonlySet<string> = new Set<NodeType>(['text', 'file', 'link', 'group'])

/** The fields that make up what an object of each type shows. */
export const NODE_CONTENT: Readonly<Record<NodeType, readonly string[]>> = {
  text: ['text'],
  file: ['file', 'subpath'],
  link: ['url'],
  group: ['label', 'background', 'backgroundStyle'],
}

/**
 * Every field of a node of each type, in the order Obsidian writes them (the JSON Canvas sample
 * file has the same order): id and type, what it shows, where it is, the color; a group's label
 * and background after its color.
 */
const GEOMETRY = ['x', 'y', 'width', 'height'] as const
const NODE_KEYS: Readonly<Record<NodeType, readonly string[]>> = {
  text: ['id', 'type', 'text', ...GEOMETRY, 'color'],
  file: ['id', 'type', 'file', 'subpath', ...GEOMETRY, 'color'],
  link: ['id', 'type', 'url', ...GEOMETRY, 'color'],
  group: ['id', 'type', ...GEOMETRY, 'color', 'label', 'background', 'backgroundStyle'],
}
const NODE_REQUIRED: ReadonlySet<string> = new Set(['text', 'file', 'url', ...GEOMETRY])
export const EXTRA_KEYS = ['kind', 'shape', 'size', 'locked', 'language', 'ink'] as const
const EDGE_KEYS = [
  'id',
  'fromNode',
  'fromSide',
  'fromEnd',
  'toNode',
  'toSide',
  'toEnd',
  'color',
  'label',
] as const
export const EDGE_EXTRA_KEYS = ['route', 'dash'] as const
const ARROW_KEYS = [
  'id',
  'from',
  'to',
  'fromEnd',
  'toEnd',
  'color',
  'label',
  'route',
  'dash',
] as const
/** Keys of the top of the file this module writes itself. */
const TOP_KEYS: ReadonlySet<string> = new Set(['nodes', 'edges', 'iztu'])

// The checks are built on first use, so importing a constant of this module costs nothing.
function buildChecks() {
  const id = z.string().min(1).max(MAX_ID_LENGTH)
  const coordinate = z.number().min(-MAX_COORDINATE).max(MAX_COORDINATE)
  const extent = z.number().min(0).max(MAX_COORDINATE)
  const color = z.union([
    z.enum(['1', '2', '3', '4', '5', '6']),
    z.string().regex(/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu),
  ])
  const side = z.enum(['top', 'right', 'bottom', 'left'])
  const end = z.enum(['none', 'arrow'])
  const route = z.enum(['straight', 'curve', 'elbow'])
  const text = z.string()
  const endpoint = z.union([
    z.strictObject({ node: id, side: side.optional() }),
    z.strictObject({ x: coordinate, y: coordinate }),
  ])
  const field: Record<string, z.ZodType> = {
    id,
    text,
    file: text,
    subpath: z.string().startsWith('#'),
    url: text,
    x: coordinate,
    y: coordinate,
    width: extent,
    height: extent,
    color,
    label: text,
    background: text,
    backgroundStyle: z.enum(['cover', 'ratio', 'repeat']),
    fromNode: id,
    toNode: id,
    fromSide: side,
    toSide: side,
    fromEnd: end,
    toEnd: end,
    from: endpoint,
    to: endpoint,
    route,
    dash: z.boolean(),
  }
  const extra: Record<string, z.ZodType> = {
    kind: z.enum(['sticky', 'text', 'shape', 'code', 'ink']),
    shape: z.enum(['rect', 'round', 'ellipse', 'diamond', 'parallelogram']),
    size: z.enum(['s', 'm', 'l']),
    locked: z.boolean(),
    language: z.string().max(64),
    ink: z.strictObject({
      tool: z.enum(['pen', 'marker']),
      width: z.number().positive().max(1000),
      points: z
        .array(coordinate)
        .refine((points) => points.length % 3 === 0, 'points come in threes'),
    }),
    route,
    dash: z.boolean(),
  }
  return { field, extra }
}

let checks: ReturnType<typeof buildChecks> | undefined

function valid(table: 'field' | 'extra', key: string, value: unknown): boolean {
  checks ??= buildChecks()
  const check = checks[table][key]
  return check?.safeParse(value).success === true
}

// ---- small helpers ------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A field the object itself has (never one from its prototype, such as `__proto__`). */
function own(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

/** The nearest whole number (never -0), as the format asks for positions and sizes. */
export function whole(value: number): number {
  const rounded = Number.isFinite(value) ? Math.round(value) : 0
  return rounded === 0 ? 0 : rounded
}

/**
 * 16 hex digits from `seed`, always the same for the same seed (a 64-bit mix of two 32-bit
 * hashes; not for security, only so that reading the same text twice gives the same ids).
 */
function hashId(seed: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let at = 0; at < seed.length; at++) {
    const code = seed.charCodeAt(at)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

/** A new id derived from `seed`, not in `taken`; it is added to `taken`. */
export function freshId(seed: string, taken: Set<string>): string {
  for (let attempt = 0; ; attempt++) {
    const id = hashId(attempt === 0 ? seed : `${seed}#${String(attempt)}`)
    if (!taken.has(id)) {
      taken.add(id)
      return id
    }
  }
}

/** True when `text` nests arrays and objects deeper than `max` (brackets in strings do not count). */
function deeperThan(text: string, max: number): boolean {
  let depth = 0
  let inString = false
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at)
    if (inString) {
      if (code === 0x5c) at++
      else if (code === 0x22) inString = false
    } else if (code === 0x22) {
      inString = true
    } else if (code === 0x5b || code === 0x7b) {
      depth++
      if (depth > max) return true
    } else if (code === 0x5d || code === 0x7d) {
      depth--
    }
  }
  return false
}

// ---- reading ------------------------------------------------------------------------------

/** Ids while a board is read. */
interface Ids {
  /**
   * Every id written in the file and every id given out so far: a new id never takes one of
   * them, not even the id of something kept aside.
   */
  readonly taken: Set<string>
  /** Ids of the objects read so far (nodes, arrows and loose arrows share them). */
  readonly used: Set<string>
}

/**
 * The id an object read gets: its own, a new one when it has none (derived from the object, so
 * the same text always gives the same id) or when an earlier object already has it. null when the
 * id is there but not usable.
 */
function idFor(raw: Record<string, unknown>, kind: string, ids: Ids): string | null {
  const id = own(raw, 'id')
  let result: string
  if (id === undefined) result = freshId(`${kind}:${JSON.stringify(raw)}`, ids.taken)
  else if (!valid('field', 'id', id)) return null
  else if (ids.used.has(id as string)) result = freshId(`${kind}:again:${id as string}`, ids.taken)
  else result = id as string
  ids.used.add(result)
  return result
}

/**
 * Reads the known fields of `raw` among `keys`: a valid value is taken (positions and sizes made
 * whole), an invalid optional one goes to `rest` as it was, a missing or invalid required one
 * makes the object unreadable (null). Unknown keys go to `rest` in the order they came. `extra`
 * handles the `iztu` field, which `keys` never holds.
 */
function readFields(
  raw: Record<string, unknown>,
  keys: readonly string[],
  required: ReadonlySet<string>,
  extra: (value: unknown) => unknown,
): { known: Record<string, unknown>; iztu: unknown; rest: Record<string, unknown> } | null {
  const knownKeys = new Set(keys)
  const known: Record<string, unknown> = {}
  const rest: [string, unknown][] = []
  let iztu: unknown
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'id' || key === 'type') continue
    if (key === 'iztu') {
      iztu = extra(value)
      if (iztu === undefined) rest.push([key, value])
    } else if (!knownKeys.has(key)) {
      rest.push([key, value])
    } else if (valid('field', key, value)) {
      known[key] = (GEOMETRY as readonly string[]).includes(key) ? whole(value as number) : value
    } else if (required.has(key)) {
      return null
    } else {
      rest.push([key, value])
    }
  }
  for (const key of keys) {
    if (required.has(key) && !Object.hasOwn(known, key)) return null
  }
  return { known, iztu, rest: Object.fromEntries(rest) }
}

/** The `iztu` field of a node or an arrow: undefined when it is not an object (kept in `rest`). */
function readExtra(value: unknown, keys: readonly string[]): Record<string, unknown> | undefined {
  if (!isRecord(value)) return undefined
  const result: Record<string, unknown> = {}
  const rest: [string, unknown][] = []
  for (const [key, item] of Object.entries(value)) {
    if (keys.includes(key) && valid('extra', key, item)) result[key] = item
    else rest.push([key, item])
  }
  return { ...result, rest: Object.fromEntries(rest) }
}

function readNode(raw: unknown, ids: Ids): BoardNode | null {
  if (!isRecord(raw)) return null
  const type = own(raw, 'type')
  if (typeof type !== 'string' || !NODE_TYPES.has(type)) return null
  const fields = readFields(raw, NODE_KEYS[type as NodeType], NODE_REQUIRED, (value) =>
    readExtra(value, EXTRA_KEYS),
  )
  if (fields === null) return null
  const id = idFor(raw, 'node', ids)
  if (id === null) return null
  const node = { id, type, ...fields.known, rest: fields.rest } as Record<string, unknown>
  if (fields.iztu !== undefined) node['iztu'] = fields.iztu
  // Every field was checked against the table of its type above.
  return node as unknown as BoardNode
}

const EDGE_REQUIRED: ReadonlySet<string> = new Set(['fromNode', 'toNode'])

function readEdge(raw: unknown, nodes: ReadonlySet<string>, ids: Ids): BoardEdge | null {
  if (!isRecord(raw)) return null
  const fields = readFields(raw, EDGE_KEYS, EDGE_REQUIRED, (value) =>
    readExtra(value, EDGE_EXTRA_KEYS),
  )
  if (fields === null) return null
  const { fromNode, toNode } = fields.known
  if (!nodes.has(fromNode as string) || !nodes.has(toNode as string)) return null
  const id = idFor(raw, 'edge', ids)
  if (id === null) return null
  const edge = { id, ...fields.known, rest: fields.rest } as Record<string, unknown>
  if (fields.iztu !== undefined) edge['iztu'] = fields.iztu
  return edge as unknown as BoardEdge
}

const ARROW_REQUIRED: ReadonlySet<string> = new Set(['from', 'to'])

function readArrow(raw: unknown, nodes: ReadonlySet<string>, ids: Ids): FreeArrow | null {
  if (!isRecord(raw)) return null
  // A loose arrow is the Iztu's own: it has no `iztu` field of its own to read.
  const fields = readFields(raw, ARROW_KEYS, ARROW_REQUIRED, () => undefined)
  if (fields === null) return null
  const ends: FreeArrow['from'][] = []
  for (const end of [fields.known['from'], fields.known['to']] as FreeArrow['from'][]) {
    if ('node' in end) {
      if (!nodes.has(end.node)) return null
      ends.push(end)
    } else {
      ends.push({ x: whole(end.x), y: whole(end.y) })
    }
  }
  const id = idFor(raw, 'arrow', ids)
  if (id === null) return null
  const [from, to] = ends
  return { ...fields.known, id, from, to, rest: fields.rest } as FreeArrow
}

function emptyBoard(bom: boolean): Board {
  const board: Board = { nodes: [], edges: [], arrows: [], rest: {} }
  if (bom) board.bom = true
  return board
}

/** Every string id written in `items`, read or not. */
function writtenIds(items: readonly unknown[], into: Set<string>): void {
  for (const item of items) {
    if (!isRecord(item)) continue
    const id = own(item, 'id')
    if (typeof id === 'string') into.add(id)
  }
}

/**
 * Reads the text of a `.canvas` file. Never throws: a text that is not a board this app opens
 * gives the reason. An empty text, or `{}`, is an empty board (a canvas just made has nothing).
 * Reading is a pure function of the text: the same text always gives the same board, ids included.
 */
export function parseBoard(
  text: string,
): { ok: true; board: Board } | { ok: false; problem: BoardProblem } {
  if (text.length > BOARD_LIMITS.bytes) return { ok: false, problem: 'too-large' }
  const bom = text.charCodeAt(0) === 0xfeff
  const body = bom ? text.slice(1) : text
  if (body.trim() === '') return { ok: true, board: emptyBoard(bom) }
  if (deeperThan(body, MAX_DEPTH)) return { ok: false, problem: 'too-large' }
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return { ok: false, problem: 'not-json' }
  }
  if (!isRecord(parsed)) return { ok: false, problem: 'not-canvas' }
  const rawNodes = own(parsed, 'nodes') === undefined ? [] : own(parsed, 'nodes')
  const rawEdges = own(parsed, 'edges') === undefined ? [] : own(parsed, 'edges')
  const rawExtra = own(parsed, 'iztu')
  if (!Array.isArray(rawNodes) || !Array.isArray(rawEdges)) {
    return { ok: false, problem: 'not-canvas' }
  }
  const keys = Object.keys(parsed)
  if (keys.length > 0 && !keys.some((key) => TOP_KEYS.has(key))) {
    return { ok: false, problem: 'not-canvas' }
  }
  const extraArrows = isRecord(rawExtra) ? own(rawExtra, 'arrows') : undefined
  const rawArrows: unknown[] = Array.isArray(extraArrows) ? extraArrows : []
  if (rawNodes.length + rawEdges.length + rawArrows.length > BOARD_LIMITS.objects) {
    return { ok: false, problem: 'too-many' }
  }

  const ids: Ids = { taken: new Set(), used: new Set() }
  for (const list of [rawNodes, rawEdges, rawArrows]) writtenIds(list, ids.taken)

  const board = emptyBoard(bom)
  const asideNodes: unknown[] = []
  for (const raw of rawNodes) {
    const node = readNode(raw, ids)
    if (node === null) asideNodes.push(raw)
    else board.nodes.push(node)
  }
  const nodeIds = new Set(board.nodes.map((node) => node.id))
  const asideEdges: unknown[] = []
  for (const raw of rawEdges) {
    const edge = readEdge(raw, nodeIds, ids)
    if (edge === null) asideEdges.push(raw)
    else board.edges.push(edge)
  }
  const asideArrows: unknown[] = []
  for (const raw of rawArrows) {
    const arrow = readArrow(raw, nodeIds, ids)
    if (arrow === null) asideArrows.push(raw)
    else board.arrows.push(arrow)
  }

  const rest: [string, unknown][] = []
  if (asideNodes.length > 0) rest.push(['nodes', asideNodes])
  if (asideEdges.length > 0) rest.push(['edges', asideEdges])
  if (isRecord(rawExtra)) {
    const extraRest: [string, unknown][] = asideArrows.length > 0 ? [['arrows', asideArrows]] : []
    for (const [key, value] of Object.entries(rawExtra)) {
      if (key !== 'arrows' || !Array.isArray(value)) extraRest.push([key, value])
    }
    if (extraRest.length > 0) rest.push(['iztu', Object.fromEntries(extraRest)])
  } else if (rawExtra !== undefined) {
    rest.push(['iztu', rawExtra])
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (!TOP_KEYS.has(key)) rest.push([key, value])
  }
  board.rest = Object.fromEntries(rest)
  return { ok: true, board }
}

// ---- writing ------------------------------------------------------------------------------

/** JSON for `value`, or undefined for what JSON cannot hold (undefined, functions). */
function json(value: unknown): string | undefined {
  // JSON.stringify gives undefined for undefined and functions, whatever its declared type says.
  const text: string | undefined = JSON.stringify(value)
  return text
}

/** `{…}` from entries already written as JSON, in their order; undefined values are left out. */
function objectText(entries: readonly (readonly [string, string | undefined])[]): string {
  const parts: string[] = []
  for (const [key, value] of entries) {
    if (value !== undefined) parts.push(`${JSON.stringify(key)}:${value}`)
  }
  return `{${parts.join(',')}}`
}

/** Unknown fields after the known ones; a key already written (a field now set) is not repeated. */
function withRest(
  entries: [string, string | undefined][],
  rest: Record<string, unknown> | undefined,
): [string, string | undefined][] {
  const written = new Set(entries.filter(([, value]) => value !== undefined).map(([key]) => key))
  for (const [key, value] of Object.entries(rest ?? {})) {
    if (!written.has(key)) entries.push([key, json(value)])
  }
  return entries
}

function fieldText(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  if (value === undefined) return undefined
  return (GEOMETRY as readonly string[]).includes(key) ? json(whole(value as number)) : json(value)
}

function extraText(
  extra: Record<string, unknown> | undefined,
  keys: readonly string[],
): string | undefined {
  if (extra === undefined) return undefined
  const entries: [string, string | undefined][] = keys.map((key) => {
    const ink = key === 'ink' ? (extra['ink'] as NodeExtra['ink']) : undefined
    if (ink !== undefined) {
      return [key, json({ tool: ink.tool, width: ink.width, points: ink.points })]
    }
    return [key, json(extra[key])]
  })
  const text = objectText(withRest(entries, extra['rest'] as Record<string, unknown> | undefined))
  return text === '{}' ? undefined : text
}

function nodeText(node: BoardNode): string {
  const record = node as unknown as Record<string, unknown>
  const entries: [string, string | undefined][] = NODE_KEYS[node.type].map((key) => [
    key,
    fieldText(record, key),
  ])
  entries.push(['iztu', extraText(node.iztu as Record<string, unknown> | undefined, EXTRA_KEYS)])
  return objectText(withRest(entries, node.rest))
}

function edgeText(edge: BoardEdge): string {
  const record = edge as unknown as Record<string, unknown>
  const entries: [string, string | undefined][] = EDGE_KEYS.map((key) => [
    key,
    fieldText(record, key),
  ])
  entries.push(['iztu', extraText(edge.iztu, EDGE_EXTRA_KEYS)])
  return objectText(withRest(entries, edge.rest))
}

function endText(end: FreeArrow['from']): string {
  return 'node' in end
    ? objectText([
        ['node', json(end.node)],
        ['side', json(end.side)],
      ])
    : objectText([
        ['x', json(whole(end.x))],
        ['y', json(whole(end.y))],
      ])
}

function arrowText(arrow: FreeArrow): string {
  const record = arrow as unknown as Record<string, unknown>
  const entries: [string, string | undefined][] = ARROW_KEYS.map((key) => [
    key,
    key === 'from' || key === 'to' ? endText(arrow[key]) : fieldText(record, key),
  ])
  return objectText(withRest(entries, arrow.rest))
}

function listText(key: string, items: readonly string[], depth: number): string {
  const indent = '\t'.repeat(depth)
  if (items.length === 0) return `${indent}"${key}":[]`
  return `${indent}"${key}":[\n${items.map((item) => `${indent}\t${item}`).join(',\n')}\n${indent}]`
}

/** The items kept aside under `rest[key]` when the board was read, as JSON. */
function aside(rest: Record<string, unknown> | undefined, key: string): string[] {
  const items = rest === undefined ? undefined : own(rest, key)
  if (!Array.isArray(items)) return []
  return items.map(json).filter((item): item is string => item !== undefined)
}

/** The `iztu` field of the top of the file: the loose arrows and what a later version keeps there. */
function topExtraText(board: Board): string | undefined {
  const extra = own(board.rest, 'iztu')
  const arrows = [
    ...board.arrows.map(arrowText),
    ...aside(isRecord(extra) ? extra : undefined, 'arrows'),
  ]
  if (extra !== undefined && !isRecord(extra) && arrows.length === 0) {
    const value = json(extra)
    return value === undefined ? undefined : `\t"iztu":${value}`
  }
  const lines: string[] = []
  if (arrows.length > 0) lines.push(listText('arrows', arrows, 2))
  if (isRecord(extra)) {
    for (const [key, value] of Object.entries(extra)) {
      if (key === 'arrows' && (arrows.length > 0 || Array.isArray(value))) continue
      const text = json(value)
      if (text !== undefined) lines.push(`\t\t${JSON.stringify(key)}:${text}`)
    }
  }
  return lines.length === 0 ? undefined : `\t"iztu":{\n${lines.join(',\n')}\n\t}`
}

/**
 * The text of a `.canvas` file for `board`, in the stable layout: Obsidian's (an object per line,
 * tabs), known keys in a fixed order and then the unknown ones in the order they came, positions
 * and sizes as whole numbers, LF, a line break at the end, and the byte order mark if the file
 * had one. A file already in this layout is given back byte for byte.
 */
export function formatBoard(board: Board): string {
  const blocks = [
    listText('nodes', [...board.nodes.map(nodeText), ...aside(board.rest, 'nodes')], 1),
    listText('edges', [...board.edges.map(edgeText), ...aside(board.rest, 'edges')], 1),
  ]
  const extra = topExtraText(board)
  if (extra !== undefined) blocks.push(extra)
  for (const [key, value] of Object.entries(board.rest)) {
    const text = json(value)
    if (!TOP_KEYS.has(key) && text !== undefined) blocks.push(`\t${JSON.stringify(key)}:${text}`)
  }
  return `${board.bom === true ? '\ufeff' : ''}{\n${blocks.join(',\n')}\n}\n`
}

// ---- what is drawn ------------------------------------------------------------------------

function drawnFields(record: Record<string, unknown>, keys: readonly string[]): readonly unknown[] {
  return keys.map((key) => {
    const value = record[key]
    return (GEOMETRY as readonly string[]).includes(key) && typeof value === 'number'
      ? whole(value)
      : value
  })
}

function drawnEnd(end: FreeArrow['from']): readonly unknown[] {
  return 'node' in end ? ['node', end.node, end.side] : ['point', whole(end.x), whole(end.y)]
}

/**
 * What a board draws, as one comparable string: its objects in order with their known fields
 * (the Iztu's included), positions and sizes as written. Unknown fields, the order of keys in the
 * file, its spacing and the byte order mark do not count.
 */
export function boardKey(board: Board): string {
  return JSON.stringify([
    board.nodes.map((node) => {
      const record = node as unknown as Record<string, unknown>
      const extra = node.iztu as Record<string, unknown> | undefined
      return [
        drawnFields(record, NODE_KEYS[node.type]),
        extra === undefined ? null : drawnFields(extra, EXTRA_KEYS),
      ]
    }),
    board.edges.map((edge) => {
      const record = edge as unknown as Record<string, unknown>
      const extra = edge.iztu as Record<string, unknown> | undefined
      return [
        drawnFields(record, EDGE_KEYS),
        extra === undefined ? null : drawnFields(extra, EDGE_EXTRA_KEYS),
      ]
    }),
    board.arrows.map((arrow) => [
      drawnFields(arrow as unknown as Record<string, unknown>, ARROW_KEYS).map((value, at) =>
        at === 1 || at === 2 ? drawnEnd(value as FreeArrow['from']) : value,
      ),
    ]),
  ])
}
