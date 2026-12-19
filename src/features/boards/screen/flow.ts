import {
  MarkerType,
  Position,
  type Edge,
  type EdgeMarker,
  type Node,
  type NodeHandle,
} from '@xyflow/react'
import type {
  Board,
  BoardColor,
  BoardEdge,
  BoardNode,
  BoardSide,
  FreeArrow,
} from '@/vault/board-format'
import { boardsStrings } from '@/features/boards/strings'
import { facing, sidePoint, type Point, type Route } from './edit'
import { isPreset } from './sticky-colors'

// The board as React Flow draws it, and what the canvas says of it. One node per object; a loose
// arrow's end on an empty point is a small node of its own (an anchor), so the arrow is an edge
// like any other and its end can be dragged. Each object has one point per side where arrows
// meet it, given to React Flow with the node (the middle of the side), so arrows are drawn at
// once, before the browser measures anything.

const text = boardsStrings.board

/**
 * JSON Canvas' preset colours (1 red … 6 purple), as the board's colour tokens (`--bc-color-1` …
 * in board-canvas.css, the theme's named hues).
 */
const PRESET: Readonly<Record<string, string>> = {
  '1': 'var(--bc-color-1)',
  '2': 'var(--bc-color-2)',
  '3': 'var(--bc-color-3)',
  '4': 'var(--bc-color-4)',
  '5': 'var(--bc-color-5)',
  '6': 'var(--bc-color-6)',
}

/** A colour of the file as CSS: a preset's hue, a hex colour as it is; null for none or junk. */
export function colorOf(color: BoardColor | undefined): string | null {
  if (color === undefined) return null
  const preset = PRESET[color]
  if (preset !== undefined) return preset
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.test(color) ? color : null
}

/**
 * A colour of its own (a hex colour another program wrote), not one of the presets: nothing says
 * text stays readable on it, so it is mixed in more lightly.
 */
export function isOwnColor(color: BoardColor | undefined): boolean {
  return color !== undefined && !isPreset(color) && colorOf(color) !== null
}

export const SIDES: readonly BoardSide[] = ['top', 'right', 'bottom', 'left']
export const POSITION: Readonly<Record<BoardSide, Position>> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}

export function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/** What kind of object it is, as the canvas draws it. */
export type ObjectKind =
  'sticky' | 'text' | 'shape' | 'card' | 'code' | 'ink' | 'file' | 'link' | 'group'

export function kindOf(object: BoardNode): ObjectKind {
  if (object.type !== 'text') return object.type
  return object.iztu?.kind ?? 'card'
}

/** What a screen reader says of an object: its text, or what it points to. */
export function describe(object: BoardNode): string {
  switch (object.type) {
    case 'text':
      return object.text.trim() === '' ? text.objectEmpty : object.text.trim().slice(0, 200)
    case 'file':
      return text.objectFile(fileName(object.file))
    case 'link':
      return text.objectLink(object.url)
    case 'group':
      return text.objectGroup(object.label ?? '')
  }
}

/** What a screen reader calls an object of this kind. */
export function roleOf(object: BoardNode): string {
  return text.kinds[kindOf(object)]
}

export function centerOf(object: BoardNode): Point {
  return { x: object.x + object.width / 2, y: object.y + object.height / 2 }
}

// ---- nodes -----------------------------------------------------------------------------------

export interface ObjectData extends Record<string, unknown> {
  object: BoardNode
  /** Its text is being edited in place. */
  editing: boolean
  /** Its points can be dragged into arrows (the select tool, not read-only, not locked). */
  editable: boolean
  /** It shows the handles that resize it (the only one selected, and editable). */
  resizable: boolean
}
export type ObjectNode = Node<ObjectData, 'object'>

export interface AnchorData extends Record<string, unknown> {
  arrow: string
  end: 'from' | 'to'
}
export type AnchorNode = Node<AnchorData, 'anchor'>
export type FlowNode = ObjectNode | AnchorNode

/** An anchor's half side: the node is a small square around the loose end. */
export const ANCHOR = 6

export function anchorId(arrow: string, end: 'from' | 'to'): string {
  return `~${end}~${arrow}`
}

/** The arrow and end an anchor's node id stands for; null for an object's id. */
export function anchorOf(id: string): { arrow: string; end: 'from' | 'to' } | null {
  const found = /^~(from|to)~(.+)$/su.exec(id)
  if (found === null) return null
  return { arrow: found[2] ?? '', end: found[1] === 'from' ? 'from' : 'to' }
}

/** The points arrows meet an object at: the middle of each side. */
function handlesOf(width: number, height: number): NodeHandle[] {
  return [
    { id: 'top', type: 'source', position: Position.Top, x: width / 2, y: 0, width: 0, height: 0 },
    {
      id: 'right',
      type: 'source',
      position: Position.Right,
      x: width,
      y: height / 2,
      width: 0,
      height: 0,
    },
    {
      id: 'bottom',
      type: 'source',
      position: Position.Bottom,
      x: width / 2,
      y: height,
      width: 0,
      height: 0,
    },
    {
      id: 'left',
      type: 'source',
      position: Position.Left,
      x: 0,
      y: height / 2,
      width: 0,
      height: 0,
    },
  ]
}

export interface NodeState {
  selected: boolean
  /** The only object selected. */
  alone: boolean
  editing: boolean
  /** The select tool on a board that can be changed. */
  editable: boolean
  /** Objects can be picked (not the hand tool). */
  selectable: boolean
  /** A place and size while a drag or a resize runs. */
  shown: { x: number; y: number; width: number; height: number } | null
}

export function objectNode(object: BoardNode, state: NodeState): ObjectNode {
  const box = state.shown ?? object
  const locked = object.iztu?.locked === true
  return {
    id: object.id,
    type: 'object',
    position: { x: box.x, y: box.y },
    width: box.width,
    height: box.height,
    measured: { width: box.width, height: box.height },
    handles: handlesOf(box.width, box.height),
    data: {
      object,
      editing: state.editing,
      editable: state.editable && !locked,
      resizable: state.editable && !locked && state.selected && state.alone && !state.editing,
    },
    selected: state.selected,
    draggable: state.editable && !locked && !state.editing,
    selectable: state.selectable,
    connectable: state.editable,
    focusable: false,
    ariaRole: 'group',
    ariaLabel: describe(object),
    domAttributes: { 'aria-roledescription': roleOf(object), tabIndex: -1 },
  }
}

export function anchorNode(
  arrow: string,
  end: 'from' | 'to',
  point: Point,
  toward: Point,
  state: { selected: boolean; editable: boolean },
): AnchorNode {
  const side = facing({ x: point.x, y: point.y, width: 0, height: 0 }, toward)
  return {
    id: anchorId(arrow, end),
    type: 'anchor',
    position: { x: point.x - ANCHOR, y: point.y - ANCHOR },
    width: ANCHOR * 2,
    height: ANCHOR * 2,
    measured: { width: ANCHOR * 2, height: ANCHOR * 2 },
    handles: [
      {
        id: 'end',
        type: 'source',
        position: POSITION[side],
        x: ANCHOR,
        y: ANCHOR,
        width: 0,
        height: 0,
      },
    ],
    data: { arrow, end },
    selected: state.selected,
    draggable: state.editable,
    selectable: true,
    connectable: false,
    focusable: false,
    domAttributes: { 'aria-hidden': 'true', tabIndex: -1 },
  }
}

// ---- edges -----------------------------------------------------------------------------------

export interface ConnectorData extends Record<string, unknown> {
  route: Route
  dash: boolean
  label: string
  /** The arrow's colour as CSS; null: the theme's quiet line. */
  color: string | null
  /** Its label is being edited. */
  editing: boolean
}
export type ConnectorEdge = Edge<ConnectorData, 'connector'>

function marker(color: string): EdgeMarker {
  return { type: MarkerType.ArrowClosed, color, width: 18, height: 18 }
}

/** An end of an arrow, as React Flow draws it: a node and its point. */
interface FlowEnd {
  node: string
  handle: string
}

function edgeOf(
  id: string,
  from: FlowEnd,
  to: FlowEnd,
  arrow: {
    fromEnd?: 'none' | 'arrow'
    toEnd?: 'none' | 'arrow'
    color?: BoardColor
    label?: string
    route?: Route
    dash?: boolean
  },
  state: { selected: boolean; editing: boolean; selectable: boolean; label: string },
): ConnectorEdge {
  const own = colorOf(arrow.color)
  const color = state.selected ? 'var(--accent)' : (own ?? 'var(--muted)')
  return {
    id,
    type: 'connector',
    source: from.node,
    sourceHandle: from.handle,
    target: to.node,
    targetHandle: to.handle,
    data: {
      route: arrow.route ?? 'curve',
      dash: arrow.dash === true,
      label: arrow.label ?? '',
      color: own,
      editing: state.editing,
    },
    ...((arrow.toEnd ?? 'arrow') === 'arrow' ? { markerEnd: marker(color) } : {}),
    ...(arrow.fromEnd === 'arrow' ? { markerStart: marker(color) } : {}),
    selected: state.selected,
    selectable: state.selectable,
    focusable: false,
    interactionWidth: 18,
    ariaRole: 'group',
    ariaLabel: state.label,
    domAttributes: { 'aria-roledescription': text.arrowRole, tabIndex: -1 },
  }
}

/** The arrows of the file between two objects that are there. */
export function fileEdge(
  arrow: BoardEdge,
  from: BoardNode,
  to: BoardNode,
  state: { selected: boolean; editing: boolean; selectable: boolean },
): ConnectorEdge {
  return edgeOf(
    arrow.id,
    { node: from.id, handle: arrow.fromSide ?? facing(from, centerOf(to)) },
    { node: to.id, handle: arrow.toSide ?? facing(to, centerOf(from)) },
    {
      ...arrow,
      ...(arrow.iztu?.route === undefined ? {} : { route: arrow.iztu.route }),
      ...(arrow.iztu?.dash === undefined ? {} : { dash: arrow.iztu.dash }),
    },
    { ...state, label: text.arrow(describe(from), describe(to)) },
  )
}

/** Where an end of a loose arrow is: a point, or the point of the side it meets its object at. */
export function endPoint(
  end: FreeArrow['from'],
  byId: ReadonlyMap<string, BoardNode>,
  toward: Point,
): Point | null {
  if (!('node' in end)) return { x: end.x, y: end.y }
  const node = byId.get(end.node)
  if (node === undefined) return null
  return sidePoint(node, end.side ?? facing(node, toward))
}

/**
 * A loose arrow: an edge between its two ends, each an object (at its side) or an anchor (a node
 * at the point), and the anchors it needs. Null when an end's object is not there.
 */
export function looseEdge(
  arrow: FreeArrow,
  byId: ReadonlyMap<string, BoardNode>,
  state: { selected: boolean; editing: boolean; selectable: boolean; editable: boolean },
  shown: (end: 'from' | 'to') => Point | null,
): { edge: ConnectorEdge; anchors: AnchorNode[] } | null {
  const rough = (end: FreeArrow['from']): Point | null => {
    if (!('node' in end)) return { x: end.x, y: end.y }
    const node = byId.get(end.node)
    return node === undefined ? null : centerOf(node)
  }
  const fromRough = shown('from') ?? rough(arrow.from)
  const toRough = shown('to') ?? rough(arrow.to)
  if (fromRough === null || toRough === null) return null
  const anchors: AnchorNode[] = []
  const flowEnd = (which: 'from' | 'to', other: Point): FlowEnd | null => {
    const end = arrow[which]
    if ('node' in end) {
      const node = byId.get(end.node)
      if (node === undefined) return null
      return { node: node.id, handle: end.side ?? facing(node, other) }
    }
    const point = shown(which) ?? { x: end.x, y: end.y }
    anchors.push(anchorNode(arrow.id, which, point, other, state))
    return { node: anchorId(arrow.id, which), handle: 'end' }
  }
  const from = flowEnd('from', toRough)
  const to = flowEnd('to', fromRough)
  if (from === null || to === null) return null
  const name = (end: FreeArrow['from']) => {
    if (!('node' in end)) return null
    const node = byId.get(end.node)
    return node === undefined ? null : describe(node)
  }
  const label = text.looseArrow(name(arrow.from), name(arrow.to))
  return { edge: edgeOf(arrow.id, from, to, arrow, { ...state, label }), anchors }
}

/** The names of the objects an object is joined to by arrows, in the board's order. */
export function connectionsOf(board: Board, id: string): string[] {
  const byId = new Map(board.nodes.map((node) => [node.id, node]))
  const names: string[] = []
  const add = (other: string) => {
    const node = byId.get(other)
    if (node !== undefined && other !== id) names.push(describe(node))
  }
  for (const each of board.edges) {
    if (each.fromNode === id) add(each.toNode)
    else if (each.toNode === id) add(each.fromNode)
  }
  for (const loose of board.arrows) {
    const ends = [loose.from, loose.to]
    if (ends.some((end) => 'node' in end && end.node === id)) {
      for (const end of ends) if ('node' in end) add(end.node)
    }
  }
  return names
}
