import type {
  Board,
  BoardColor,
  BoardEnd,
  BoardNode,
  FreeArrow,
  NodeExtra,
} from '@/vault/board-format'
import { listStrings } from './list-strings'

// The board as a list (the canvas's other view, for a screen reader and the keyboard): its objects
// grouped by the frame that holds them, in reading order, each with what it is, what it says and
// where its arrows go. Pure: the list view draws it, nothing here touches the page.
//
// A frame holds an object whose box lies whole inside its own, as Obsidian moves the objects of a
// group with it; with frames inside frames, the smallest one. An object half in a frame is outside.

/** What an object is, as the list names it. */
export type ObjectKind =
  | 'sticky'
  | 'text'
  | 'shape'
  | 'code'
  | 'ink'
  | 'note'
  | 'image'
  | 'drawing'
  | 'board'
  | 'file'
  | 'link'

/**
 * Which way an arrow points, seen from one of its ends: to the other end, from it (the head is
 * here), both ways, or neither (a line).
 */
export type LinkWay = 'to' | 'from' | 'both' | 'line'

export interface ListLink {
  way: LinkWay
  /** The other end's name; null when that end is an empty point of the board (a loose arrow). */
  other: string | null
  otherId: string | null
  label: string | null
}

export interface ListObject {
  id: string
  kind: ObjectKind
  /** Its name in one short line, as an arrow's other end calls it (objectName). */
  name: string
  /**
   * What it says: a text's words without the Markdown marks (lines kept), a code block's code, a
   * file's name (a note's without `.md`), a link's address; '' when it says nothing.
   */
  text: string
  color: BoardColor | null
  shape: NonNullable<NodeExtra['shape']> | null
  language: string | null
  /** The heading or block of a file the object points at ('#Busca'). */
  subpath: string | null
  links: ListLink[]
}

export interface ListSection {
  /** The frame's id; null for the objects no frame holds. */
  id: string | null
  /** The frame's name, '' when it has none (and for the objects outside every frame). */
  label: string
  color: BoardColor | null
  /** The frame's own arrows. */
  links: ListLink[]
  objects: ListObject[]
}

export interface BoardOutline {
  /** The frames in reading order, then the objects outside every frame (when there are some). */
  sections: ListSection[]
  /** Objects that are not frames. */
  objects: number
  frames: number
  /** Arrows between objects and loose arrows. */
  arrows: number
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Reading order: from the top down and, along a row, from left to right. A row is the topmost
 * object left and every object that begins above its middle; objects in the same place keep the
 * board's order.
 */
export function readingOrder<T extends Box>(boxes: readonly T[]): T[] {
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)
  const ordered: T[] = []
  let row: T[] = []
  let middle = 0
  const endRow = () => {
    ordered.push(...row.sort((a, b) => a.x - b.x || a.y - b.y))
    row = []
  }
  for (const box of sorted) {
    if (row.length > 0 && box.y >= middle) endRow()
    if (row.length === 0) middle = box.y + box.height / 2
    row.push(box)
  }
  endRow()
  return ordered
}

const IMAGE = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp)$/iu
const NAME_LENGTH = 60

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

function kindOf(node: BoardNode): ObjectKind {
  switch (node.type) {
    case 'text':
      return node.iztu?.kind ?? 'text'
    case 'file': {
      const name = node.file.toLowerCase()
      if (name.endsWith('.md')) return 'note'
      if (IMAGE.test(name)) return 'image'
      if (name.endsWith('.excalidraw')) return 'drawing'
      if (name.endsWith('.canvas')) return 'board'
      return 'file'
    }
    case 'link':
      return 'link'
    case 'group':
      // Frames are sections, never objects of one; this keeps the switch whole.
      return 'text'
  }
}

/** A code object's text is a fenced block: its language and its code. */
function fenced(text: string): { language: string | null; code: string } {
  const match = /^\s*(`{3,}|~{3,})[ \t]*([^\s`]*)[^\n]*\n([\s\S]*?)\n?\1[ \t]*\s*$/u.exec(text)
  if (match === null) return { language: null, code: text.trim() }
  return { language: match[2] === '' ? null : (match[2] ?? null), code: match[3] ?? '' }
}

/**
 * The words of light Markdown as they read: headings, emphasis, strikes, highlights, inline code
 * and links lose their marks (a link reads as its words, a `[[link]]` as its name or alias); list
 * dashes become bullets; blank lines around the text go and runs of them become one. What only
 * looks like a mark (`snake_case`, `2 * 3`) stays.
 */
export function plainText(markdown: string): string {
  const lines = markdown
    .replace(/\r\n?/gu, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/^(\s*)#{1,6}\s+/u, '$1')
        .replace(/^(\s*)[-*+]\s+/u, '$1• ')
        .replace(/!?\[\[([^\]|]+)\|([^\]]+)\]\]/gu, '$2')
        .replace(/!?\[\[([^\]]+)\]\]/gu, (_, target: string) =>
          fileName(target.split('#')[0] ?? target).replace(/\.md$/iu, ''),
        )
        .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1')
        .replace(/`([^`]+)`/gu, '$1')
        .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/gu, '$2')
        .replace(/(~~|==)(?=\S)(.+?)(?<=\S)\1/gu, '$2')
        .replace(/(^|[^\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/gu, '$1$2')
        .replace(/(^|[^\w_])_(?=\S)([^_]+?)(?<=\S)_(?![\w_])/gu, '$1$2')
        .trimEnd(),
    )
  return lines
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .replace(/^\n+|\n+$/gu, '')
}

/** What an object says, as the list shows it. */
function textOf(node: BoardNode): string {
  switch (node.type) {
    case 'text': {
      const kind = node.iztu?.kind
      if (kind === 'ink') return ''
      if (kind === 'code') return fenced(node.text).code
      return plainText(node.text)
    }
    case 'file': {
      const name = fileName(node.file)
      return name.toLowerCase().endsWith('.md') ? name.slice(0, -3) : name
    }
    case 'link':
      return node.url
    case 'group':
      return node.label?.trim() ?? ''
  }
}

function shortened(line: string): string {
  return line.length <= NAME_LENGTH ? line : `${line.slice(0, NAME_LENGTH - 1).trimEnd()}…`
}

/** An object's name where another object points at it: its first line, or what it is. */
export function objectName(node: BoardNode): string {
  if (node.type === 'group') {
    const label = node.label?.trim() ?? ''
    return label === '' ? listStrings.unnamedFrame : shortened(label)
  }
  const kind = kindOf(node)
  if (kind === 'ink') return listStrings.kind.ink
  const first = textOf(node)
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line !== '')
  return first === undefined ? listStrings.empty(kind) : shortened(first)
}

/** Whether `box` lies whole inside `frame`. */
function inside(box: Box, frame: Box): boolean {
  return (
    box.x >= frame.x &&
    box.y >= frame.y &&
    box.x + box.width <= frame.x + frame.width &&
    box.y + box.height <= frame.y + frame.height
  )
}

const WAY_ORDER: Readonly<Record<LinkWay, number>> = { to: 0, both: 1, line: 2, from: 3 }

function wayOf(headThere: boolean, headHere: boolean): LinkWay {
  if (headThere && headHere) return 'both'
  if (headThere) return 'to'
  if (headHere) return 'from'
  return 'line'
}

/** JSON Canvas' ends: the start has no head unless it says so, the end has one unless it says not. */
const headAtStart = (end: BoardEnd | undefined) => end === 'arrow'
const headAtEnd = (end: BoardEnd | undefined) => end !== 'none'

function cleanLabel(label: string | undefined): string | null {
  const trimmed = label?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/** Every object's arrows, by the object's id. */
function linksById(board: Board, byId: ReadonlyMap<string, BoardNode>): Map<string, ListLink[]> {
  const links = new Map<string, ListLink[]>()
  const nameOf = (id: string | null) => {
    if (id === null) return null
    const node = byId.get(id)
    return node === undefined ? null : objectName(node)
  }
  const add = (at: string, link: ListLink) => {
    let list = links.get(at)
    if (list === undefined) {
      list = []
      links.set(at, list)
    }
    list.push(link)
  }
  const connect = (
    from: string | null,
    to: string | null,
    fromEnd: BoardEnd | undefined,
    toEnd: BoardEnd | undefined,
    label: string | null,
  ) => {
    // An end at a missing object reads as an end at an empty point.
    const start = from !== null && byId.has(from) ? from : null
    const end = to !== null && byId.has(to) ? to : null
    if (start !== null) {
      add(start, {
        way: wayOf(headAtEnd(toEnd), headAtStart(fromEnd)),
        other: nameOf(end),
        otherId: end,
        label,
      })
    }
    if (end !== null && end !== start) {
      add(end, {
        way: wayOf(headAtStart(fromEnd), headAtEnd(toEnd)),
        other: nameOf(start),
        otherId: start,
        label,
      })
    }
  }
  for (const arrow of board.edges) {
    connect(arrow.fromNode, arrow.toNode, arrow.fromEnd, arrow.toEnd, cleanLabel(arrow.label))
  }
  for (const arrow of board.arrows) {
    connect(
      endNode(arrow.from),
      endNode(arrow.to),
      arrow.fromEnd,
      arrow.toEnd,
      cleanLabel(arrow.label),
    )
  }
  for (const list of links.values()) list.sort((a, b) => WAY_ORDER[a.way] - WAY_ORDER[b.way])
  return links
}

function endNode(end: FreeArrow['from']): string | null {
  return 'node' in end ? end.node : null
}

function listObject(node: BoardNode, links: readonly ListLink[]): ListObject {
  const kind = kindOf(node)
  let language: string | null = null
  if (kind === 'code' && node.type === 'text') {
    const named = node.iztu?.language?.trim() ?? ''
    language = named === '' ? fenced(node.text).language : named
  }
  return {
    id: node.id,
    kind,
    name: objectName(node),
    text: textOf(node),
    color: node.color ?? null,
    shape: node.type === 'text' && kind === 'shape' ? (node.iztu?.shape ?? null) : null,
    language,
    subpath: node.type === 'file' ? (node.subpath ?? null) : null,
    links: [...links],
  }
}

/** The board as the list shows it. */
export function outlineBoard(board: Board): BoardOutline {
  const byId = new Map(board.nodes.map((node) => [node.id, node]))
  const links = linksById(board, byId)
  const frames = readingOrder(board.nodes.filter((node) => node.type === 'group'))
  const objects = readingOrder(board.nodes.filter((node) => node.type !== 'group'))
  // The smallest frame around each object, if any.
  const held = new Map<string, BoardNode[]>(frames.map((frame) => [frame.id, []]))
  const loose: BoardNode[] = []
  for (const object of objects) {
    let holder: BoardNode | null = null
    for (const frame of frames) {
      if (!inside(object, frame)) continue
      if (holder === null || frame.width * frame.height < holder.width * holder.height) {
        holder = frame
      }
    }
    if (holder === null) loose.push(object)
    else held.get(holder.id)?.push(object)
  }
  const toObjects = (nodes: readonly BoardNode[]) =>
    nodes.map((node) => listObject(node, links.get(node.id) ?? []))
  const sections: ListSection[] = frames.map((frame) => ({
    id: frame.id,
    label: textOf(frame),
    color: frame.color ?? null,
    links: links.get(frame.id) ?? [],
    objects: toObjects(held.get(frame.id) ?? []),
  }))
  if (loose.length > 0) {
    sections.push({ id: null, label: '', color: null, links: [], objects: toObjects(loose) })
  }
  return {
    sections,
    objects: objects.length,
    frames: frames.length,
    arrows: board.edges.length + board.arrows.length,
  }
}
