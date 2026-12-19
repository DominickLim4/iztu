import {
  BOARD_LIMITS,
  whole,
  type Board,
  type BoardColor,
  type BoardEdge,
  type BoardEnd,
  type BoardNode,
  type BoardSide,
  type FreeArrow,
  type NodeExtra,
} from '@/vault/board-format'

// What the person does to a board, as pure changes of its value. The canvas commits the board one
// of these returns, the history keeps the step, the buffer saves it. Every board returned is one
// the file format writes back as it is: positions and sizes in whole numbers (the file has whole
// numbers; a fraction would read as a change against the saved file that nobody made), no more
// objects than a board holds, fields left out rather than written with their default. A locked
// object is not moved, resized, retyped, restyled or taken away; only unlocking changes it.
//
// How the objects the Iztu makes are written (nodes of type text, so Obsidian shows their text):
// - sticky note: `iztu.kind: 'sticky'` with `iztu.size` (s, m, l: the side of its square) and a
//   colour (yellow, '3', when made);
// - free text: `iztu.kind: 'text'` (a text node without a kind is a card, as Obsidian draws it);
// - shape: `iztu.kind: 'shape'` with `iztu.shape` (rect, round, ellipse, diamond, parallelogram).

export type NewKind = 'sticky' | 'text' | 'shape'
export type StickySize = 's' | 'm' | 'l'
export type Shape = NonNullable<NodeExtra['shape']>
export type Route = 'straight' | 'curve' | 'elbow'
/** Where an arrow points: none, the end (JSON Canvas' default), or both ends. */
export type Ends = 'none' | 'end' | 'both'
export type MakeId = () => string
export interface Point {
  x: number
  y: number
}
export type End = { node: string; side?: BoardSide } | Point

/** The side of a sticky note's square, by size. */
export const STICKY_SIZES: Readonly<Record<StickySize, number>> = { s: 160, m: 220, l: 300 }
const TEXT_SIZE = { width: 280, height: 64 }
const SHAPE_SIZE = { width: 200, height: 120 }
/** How far a copy sits from its original, and a new object from one already at its place. */
export const STEP = 24
/** The smallest an object gets when resized. */
export const MIN_SIZE = 24
/** The most text a pasted text brings into one sticky note. */
export const MAX_PASTED_TEXT = 5000

// ---- small helpers -------------------------------------------------------------------------

function isLocked(node: BoardNode): boolean {
  return node.iztu?.locked === true
}

/** How many objects the board holds, as BOARD_LIMITS counts them. */
export function objectCount(board: Board): number {
  return board.nodes.length + board.edges.length + board.arrows.length
}

/** Whether `more` objects fit on the board. */
export function roomFor(board: Board, more: number): boolean {
  return objectCount(board) + more <= BOARD_LIMITS.objects
}

/** An id no object, arrow or loose arrow of the board has. */
function freshId(board: Board, make: MakeId, taken: Set<string>): string {
  if (taken.size === 0) {
    for (const node of board.nodes) taken.add(node.id)
    for (const each of board.edges) taken.add(each.id)
    for (const each of board.arrows) taken.add(each.id)
  }
  for (;;) {
    const id = make()
    if (!taken.has(id)) {
      taken.add(id)
      return id
    }
  }
}

function withExtra(
  node: BoardNode,
  change: { [K in Exclude<keyof NodeExtra, 'rest'>]?: NodeExtra[K] | undefined },
): BoardNode {
  const extra: Record<string, unknown> = Object.fromEntries(
    Object.entries({ ...node.iztu, rest: node.iztu?.rest ?? {}, ...change }).filter(
      ([, value]) => value !== undefined,
    ),
  )
  const rest = extra['rest'] as Record<string, unknown>
  const empty = Object.keys(extra).length === 1 && Object.keys(rest).length === 0
  const next = { ...node }
  if (empty) delete next.iztu
  else next.iztu = extra as unknown as NodeExtra
  return next
}

function mapNodes(
  board: Board,
  ids: Iterable<string>,
  change: (node: BoardNode) => BoardNode,
): Board {
  const wanted = new Set(ids)
  const nodes = board.nodes.map((node) =>
    !wanted.has(node.id) || isLocked(node) ? node : change(node),
  )
  return nodes.some((node, at) => node !== board.nodes[at]) ? { ...board, nodes } : board
}

/** The middle of a side of an object (or its centre): where an arrow leaves it. */
export function sidePoint(node: BoardNode, side: BoardSide | undefined): Point {
  const cx = node.x + node.width / 2
  const cy = node.y + node.height / 2
  switch (side) {
    case 'top':
      return { x: cx, y: node.y }
    case 'bottom':
      return { x: cx, y: node.y + node.height }
    case 'left':
      return { x: node.x, y: cy }
    case 'right':
      return { x: node.x + node.width, y: cy }
    default:
      return { x: cx, y: cy }
  }
}

/** The side of `from` that faces `to` (as Obsidian picks one for an arrow whose file names none). */
export function facing(
  from: { x: number; y: number; width: number; height: number },
  to: Point,
): BoardSide {
  const dx = to.x - (from.x + from.width / 2)
  const dy = to.y - (from.y + from.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'bottom' : 'top'
}

// ---- creating ------------------------------------------------------------------------------

function sizeOf(kind: NewKind): { width: number; height: number } {
  if (kind === 'sticky') return { width: STICKY_SIZES.m, height: STICKY_SIZES.m }
  return kind === 'text' ? TEXT_SIZE : SHAPE_SIZE
}

/**
 * A new object of `kind`, empty, centred on `center` (moved down and right while another object
 * sits exactly there, so one made after another is not hidden under it). Null when the board is
 * full.
 */
export function createObject(
  board: Board,
  kind: NewKind,
  center: Point,
  make: MakeId,
  text = '',
): { board: Board; id: string } | null {
  if (!roomFor(board, 1)) return null
  const { width, height } = sizeOf(kind)
  let x = whole(center.x - width / 2)
  let y = whole(center.y - height / 2)
  const corners = new Set(board.nodes.map((node) => `${String(node.x)},${String(node.y)}`))
  while (corners.has(`${String(x)},${String(y)}`)) {
    x += STEP
    y += STEP
  }
  const id = freshId(board, make, new Set())
  const iztu: NodeExtra =
    kind === 'sticky'
      ? { kind: 'sticky', size: 'm', rest: {} }
      : kind === 'shape'
        ? { kind: 'shape', shape: 'rect', rest: {} }
        : { kind: 'text', rest: {} }
  const node: BoardNode = {
    id,
    type: 'text',
    text,
    x,
    y,
    width,
    height,
    ...(kind === 'sticky' ? { color: '3' as const } : {}),
    iztu,
    rest: {},
  }
  return { board: { ...board, nodes: [...board.nodes, node] }, id }
}

// ---- arranging -----------------------------------------------------------------------------

export interface Geometry {
  x?: number
  y?: number
  width?: number
  height?: number
}

/** Places and sizes given by id (what a drag or a resize ended with), in whole numbers. */
export function setGeometry(board: Board, changes: ReadonlyMap<string, Geometry>): Board {
  return mapNodes(board, changes.keys(), (node) => {
    const change = changes.get(node.id) ?? {}
    const next = {
      ...node,
      x: whole(change.x ?? node.x),
      y: whole(change.y ?? node.y),
      width: Math.max(MIN_SIZE, whole(change.width ?? node.width)),
      height: Math.max(MIN_SIZE, whole(change.height ?? node.height)),
    }
    const same =
      next.x === node.x &&
      next.y === node.y &&
      next.width === node.width &&
      next.height === node.height
    if (same) return node
    // A sticky note resized off its square is no longer one of the three sizes.
    if (
      node.iztu?.size !== undefined &&
      (next.width !== node.width || next.height !== node.height)
    ) {
      const size = node.iztu.size
      const side = STICKY_SIZES[size]
      if (next.width !== side || next.height !== side) return withExtra(next, { size: undefined })
    }
    return next
  })
}

/** The objects moved by (dx, dy), in whole numbers; loose ends given by arrow id move too. */
export function moveBy(board: Board, ids: Iterable<string>, dx: number, dy: number): Board {
  const changes = new Map<string, Geometry>()
  const wanted = new Set(ids)
  for (const node of board.nodes) {
    if (wanted.has(node.id)) changes.set(node.id, { x: node.x + dx, y: node.y + dy })
  }
  let next = setGeometry(board, changes)
  if (board.arrows.some((loose) => wanted.has(loose.id))) {
    const shift = (end: End): End =>
      'node' in end ? end : { x: whole(end.x + dx), y: whole(end.y + dy) }
    next = {
      ...next,
      arrows: next.arrows.map((loose) =>
        wanted.has(loose.id) ? { ...loose, from: shift(loose.from), to: shift(loose.to) } : loose,
      ),
    }
  }
  return next
}

/** A loose arrow's end moved to a point (a dragged loose end). */
export function setLooseEnd(board: Board, id: string, which: 'from' | 'to', point: Point): Board {
  const arrows = board.arrows.map((loose) =>
    loose.id !== id || 'node' in loose[which]
      ? loose
      : { ...loose, [which]: { x: whole(point.x), y: whole(point.y) } },
  )
  return arrows.some((loose, at) => loose !== board.arrows[at]) ? { ...board, arrows } : board
}

/**
 * The board without the objects and arrows named (edges and loose arrows by id). Locked objects
 * stay. Arrows of an object taken away go with it; a loose arrow's end on it stays where it was.
 */
export function removeObjects(
  board: Board,
  nodeIds: Iterable<string>,
  arrowIds: Iterable<string>,
): Board {
  const gone = new Map<string, BoardNode>()
  const wanted = new Set(nodeIds)
  for (const node of board.nodes) {
    if (wanted.has(node.id) && !isLocked(node)) gone.set(node.id, node)
  }
  const arrowsGone = new Set(arrowIds)
  const loosen = (end: End): End => {
    if (!('node' in end)) return end
    const node = gone.get(end.node)
    if (node === undefined) return end
    const point = sidePoint(node, end.side)
    return { x: whole(point.x), y: whole(point.y) }
  }
  const nodes = board.nodes.filter((node) => !gone.has(node.id))
  const edges = board.edges.filter(
    (each) => !arrowsGone.has(each.id) && !gone.has(each.fromNode) && !gone.has(each.toNode),
  )
  const arrows = board.arrows
    .filter((loose) => !arrowsGone.has(loose.id))
    .map((loose) => {
      const from = loosen(loose.from)
      const to = loosen(loose.to)
      return from === loose.from && to === loose.to ? loose : { ...loose, from, to }
    })
  const same =
    nodes.length === board.nodes.length &&
    edges.length === board.edges.length &&
    arrows.length === board.arrows.length &&
    arrows.every((loose, at) => loose === board.arrows[at])
  return same ? board : { ...board, nodes, edges, arrows }
}

/**
 * Copies of the objects named, STEP down and right of them, with copies of the arrows between
 * them; the copies' ids, in order. Null when they do not fit on the board.
 */
export function duplicate(
  board: Board,
  nodeIds: Iterable<string>,
  make: MakeId,
): { board: Board; ids: string[] } | null {
  const clip = copyOf(board, nodeIds, [])
  if (clip.nodes.length === 0) return null
  const box = bounds(clip)
  return pasteInto(
    board,
    clip,
    { x: box.x + box.width / 2 + STEP, y: box.y + box.height / 2 + STEP },
    make,
  )
}

/** The objects named moved to the front (drawn over the others), keeping their own order. */
export function bringToFront(board: Board, ids: Iterable<string>): Board {
  const wanted = new Set(ids)
  const moving = board.nodes.filter((node) => wanted.has(node.id))
  if (moving.length === 0) return board
  return { ...board, nodes: [...board.nodes.filter((node) => !wanted.has(node.id)), ...moving] }
}

/** The objects named moved to the back (drawn under the others), keeping their own order. */
export function sendToBack(board: Board, ids: Iterable<string>): Board {
  const wanted = new Set(ids)
  const moving = board.nodes.filter((node) => wanted.has(node.id))
  if (moving.length === 0) return board
  return { ...board, nodes: [...moving, ...board.nodes.filter((node) => !wanted.has(node.id))] }
}

/** Locks (or unlocks) the objects named. */
export function setLocked(board: Board, ids: Iterable<string>, locked: boolean): Board {
  const wanted = new Set(ids)
  const nodes = board.nodes.map((node) =>
    !wanted.has(node.id) || isLocked(node) === locked
      ? node
      : withExtra(node, { locked: locked ? true : undefined }),
  )
  return nodes.some((node, at) => node !== board.nodes[at]) ? { ...board, nodes } : board
}

/**
 * The objects' ids in reading order: rows from the top (an object whose top is above the middle
 * of the row's first object is in its row), each row from the left.
 */
export function readingOrder(board: Board): string[] {
  const byTop = [...board.nodes].sort((a, b) => a.y - b.y || a.x - b.x)
  const out: string[] = []
  let row: BoardNode[] = []
  let limit = -Infinity
  const flush = () => {
    row.sort((a, b) => a.x - b.x || a.y - b.y)
    for (const node of row) out.push(node.id)
    row = []
  }
  for (const node of byTop) {
    if (row.length > 0 && node.y >= limit) flush()
    if (row.length === 0) limit = node.y + node.height / 2
    row.push(node)
  }
  flush()
  return out
}

// ---- properties ----------------------------------------------------------------------------

/** The text of a text object; a locked one, or anything else, keeps its own. */
export function setText(board: Board, id: string, text: string, height?: number): Board {
  return mapNodes(board, [id], (node) => {
    if (node.type !== 'text') return node
    const taller = height === undefined ? node.height : Math.max(node.height, whole(height))
    if (node.text === text && taller === node.height) return node
    return { ...node, text, height: taller }
  })
}

/** The colour of objects and arrows (undefined: none, the theme's own). */
export function setColor(
  board: Board,
  nodeIds: Iterable<string>,
  arrowIds: Iterable<string>,
  color: BoardColor | undefined,
): Board {
  const recolor = <T extends { color?: BoardColor }>(item: T): T => {
    if (item.color === color) return item
    const next = { ...item }
    if (color === undefined) delete next.color
    else next.color = color
    return next
  }
  let next = mapNodes(board, nodeIds, recolor)
  const wanted = new Set(arrowIds)
  if (wanted.size > 0) {
    next = {
      ...next,
      edges: next.edges.map((each) => (wanted.has(each.id) ? recolor(each) : each)),
      arrows: next.arrows.map((each) => (wanted.has(each.id) ? recolor(each) : each)),
    }
  }
  return next
}

/** The size of sticky notes (their square); other objects keep theirs. */
export function setSize(board: Board, ids: Iterable<string>, size: StickySize): Board {
  const side = STICKY_SIZES[size]
  return mapNodes(board, ids, (node) => {
    if (node.iztu?.kind !== 'sticky') return node
    if (node.iztu.size === size && node.width === side && node.height === side) return node
    return withExtra({ ...node, width: side, height: side }, { size })
  })
}

/** The outline of shapes; other objects keep theirs. */
export function setShape(board: Board, ids: Iterable<string>, shape: Shape): Board {
  return mapNodes(board, ids, (node) =>
    node.iztu?.kind !== 'shape' || node.iztu.shape === shape ? node : withExtra(node, { shape }),
  )
}

// ---- arrows --------------------------------------------------------------------------------

/** Every arrow of the board, between objects and loose, as the properties name them. */
export function arrowsOf(board: Board): (BoardEdge | FreeArrow)[] {
  return [...board.edges, ...board.arrows]
}

function asEnd(end: End): End {
  if ('node' in end)
    return end.side === undefined ? { node: end.node } : { node: end.node, side: end.side }
  return { x: whole(end.x), y: whole(end.y) }
}

/**
 * An arrow from `from` to `to`: between two objects, an arrow of the file (Obsidian draws it);
 * with an end on an empty point, a loose arrow (only the Iztu draws it). Null for an arrow from an
 * object to itself, to an object that is not there, or when the board is full.
 */
export function connect(
  board: Board,
  from: End,
  to: End,
  make: MakeId,
): { board: Board; id: string } | null {
  if (!roomFor(board, 1)) return null
  const ids = new Set(board.nodes.map((node) => node.id))
  for (const end of [from, to]) if ('node' in end && !ids.has(end.node)) return null
  if ('node' in from && 'node' in to && from.node === to.node) return null
  const id = freshId(board, make, new Set())
  if ('node' in from && 'node' in to) {
    const made: BoardEdge = {
      id,
      fromNode: from.node,
      ...(from.side === undefined ? {} : { fromSide: from.side }),
      toNode: to.node,
      ...(to.side === undefined ? {} : { toSide: to.side }),
      rest: {},
    }
    return { board: { ...board, edges: [...board.edges, made] }, id }
  }
  const loose: FreeArrow = { id, from: asEnd(from), to: asEnd(to) }
  return { board: { ...board, arrows: [...board.arrows, loose] }, id }
}

export interface ArrowStyle {
  route?: Route
  dash?: boolean
  ends?: Ends
  /** '' takes the label away. */
  label?: string
  color?: BoardColor | null
}

function endsOf(ends: Ends): { fromEnd?: BoardEnd; toEnd?: BoardEnd } {
  if (ends === 'none') return { toEnd: 'none' }
  return ends === 'both' ? { fromEnd: 'arrow' } : {}
}

/** Which ends of an arrow point (JSON Canvas: the start none, the end an arrow, unless said). */
export function endsOfArrow(arrow: { fromEnd?: BoardEnd; toEnd?: BoardEnd }): Ends {
  const start = arrow.fromEnd === 'arrow'
  const end = (arrow.toEnd ?? 'arrow') === 'arrow'
  if (start && end) return 'both'
  return end ? 'end' : start ? 'both' : 'none'
}

function setFields<T extends object>(item: T, fields: Record<string, unknown>): T {
  return Object.fromEntries(
    Object.entries({ ...item, ...fields }).filter(([, value]) => value !== undefined),
  ) as T
}

/** Route, dash, ends and label of the arrows named (of the file and loose). */
export function setArrowStyle(board: Board, ids: Iterable<string>, style: ArrowStyle): Board {
  const wanted = new Set(ids)
  const top: Record<string, unknown> = {}
  if (style.ends !== undefined) {
    const ends = endsOf(style.ends)
    top['fromEnd'] = ends.fromEnd
    top['toEnd'] = ends.toEnd
  }
  if (style.label !== undefined) top['label'] = style.label === '' ? undefined : style.label
  const own: Record<string, unknown> = {}
  if (style.route !== undefined) own['route'] = style.route === 'curve' ? undefined : style.route
  if (style.dash !== undefined) own['dash'] = style.dash ? true : undefined
  const edges = board.edges.map((each) => {
    if (!wanted.has(each.id)) return each
    let next = setFields(each, top)
    if (Object.keys(own).length > 0) {
      const extra = setFields({ ...each.iztu, rest: each.iztu?.rest ?? {} }, own)
      const empty = Object.keys(extra).length === 1 && Object.keys(extra.rest).length === 0
      next = setFields(next, { iztu: empty ? undefined : extra })
    }
    return next
  })
  const arrows = board.arrows.map((each) =>
    wanted.has(each.id) ? setFields(each, { ...top, ...own }) : each,
  )
  return { ...board, edges, arrows }
}

// ---- copying -------------------------------------------------------------------------------

/** The box around a board's objects and loose ends. */
export function bounds(board: Board): { x: number; y: number; width: number; height: number } {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  const add = (x: number, y: number, width = 0, height = 0) => {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
  }
  for (const node of board.nodes) add(node.x, node.y, node.width, node.height)
  for (const loose of board.arrows) {
    for (const end of [loose.from, loose.to]) if (!('node' in end)) add(end.x, end.y)
  }
  if (left === Infinity) return { x: 0, y: 0, width: 0, height: 0 }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * The part of a board that is copied: the objects named, the arrows between them, and the loose
 * arrows named or leaving one of them (an end on an object not copied stays where it was).
 */
export function copyOf(board: Board, nodeIds: Iterable<string>, arrowIds: Iterable<string>): Board {
  const wanted = new Set(nodeIds)
  const nodes = board.nodes.filter((node) => wanted.has(node.id))
  const kept = new Map(nodes.map((node) => [node.id, node]))
  const all = new Map(board.nodes.map((node) => [node.id, node]))
  const named = new Set(arrowIds)
  const edges = board.edges.filter((each) => kept.has(each.fromNode) && kept.has(each.toNode))
  const settle = (end: End): End => {
    if (!('node' in end) || kept.has(end.node)) return end
    const node = all.get(end.node)
    if (node === undefined) return end
    const point = sidePoint(node, end.side)
    return { x: whole(point.x), y: whole(point.y) }
  }
  const arrows = board.arrows
    .filter(
      (loose) =>
        named.has(loose.id) ||
        ('node' in loose.from && kept.has(loose.from.node)) ||
        ('node' in loose.to && kept.has(loose.to.node)),
    )
    .map((loose) => ({ ...loose, from: settle(loose.from), to: settle(loose.to) }))
  return { nodes, edges, arrows, rest: {} }
}

/**
 * A copied board put into `board` with new ids, its box centred on `at` (or STEP down and right of
 * where it was copied from, when no point is given). The new objects' ids, in order. Null when
 * there is nothing to paste or it does not fit.
 */
export function pasteInto(
  board: Board,
  clip: Board,
  at: Point | null,
  make: MakeId,
): { board: Board; ids: string[] } | null {
  const count = objectCount(clip)
  if (count === 0 || !roomFor(board, count)) return null
  const box = bounds(clip)
  const dx = at === null ? STEP : whole(at.x - (box.x + box.width / 2))
  const dy = at === null ? STEP : whole(at.y - (box.y + box.height / 2))
  const taken = new Set<string>()
  const renamed = new Map<string, string>()
  const nodes = clip.nodes.map((node) => {
    const id = freshId(board, make, taken)
    renamed.set(node.id, id)
    return { ...node, id, x: whole(node.x + dx), y: whole(node.y + dy) }
  })
  const edges = clip.edges.flatMap((each) => {
    const from = renamed.get(each.fromNode)
    const to = renamed.get(each.toNode)
    if (from === undefined || to === undefined) return []
    return [{ ...each, id: freshId(board, make, taken), fromNode: from, toNode: to }]
  })
  const move = (end: End): End | null => {
    if ('node' in end) {
      const node = renamed.get(end.node)
      return node === undefined ? null : { ...end, node }
    }
    return { x: whole(end.x + dx), y: whole(end.y + dy) }
  }
  const arrows = clip.arrows.flatMap((loose) => {
    const from = move(loose.from)
    const to = move(loose.to)
    if (from === null || to === null) return []
    return [{ ...loose, id: freshId(board, make, taken), from, to }]
  })
  return {
    board: {
      ...board,
      nodes: [...board.nodes, ...nodes],
      edges: [...board.edges, ...edges],
      arrows: [...board.arrows, ...arrows],
    },
    ids: nodes.map((node) => node.id),
  }
}
