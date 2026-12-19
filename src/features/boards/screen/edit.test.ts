import { describe, expect, it } from 'vitest'
import {
  BOARD_LIMITS,
  formatBoard,
  parseBoard,
  type Board,
  type BoardEdge,
  type BoardNode,
  type FreeArrow,
} from '@/vault/board-format'
import {
  STICKY_SIZES,
  arrowsOf,
  bringToFront,
  connect,
  copyOf,
  createObject,
  duplicate,
  moveBy,
  pasteInto,
  readingOrder,
  removeObjects,
  sendToBack,
  setArrowStyle,
  setColor,
  setGeometry,
  setLocked,
  setShape,
  setSize,
  setText,
} from './edit'

// What the person does to a board, as pure changes of its value: what the canvas commits (and the
// history keeps) is always a board the file format can write back as it is. Positions and sizes
// are whole numbers: the file is written with whole numbers, and a fraction would make the join
// see a change against the saved version that nobody made.

function note(id: string, x = 0, y = 0, extra: Partial<BoardNode> = {}): BoardNode {
  return {
    id,
    type: 'text',
    text: id.toUpperCase(),
    x,
    y,
    width: 200,
    height: 100,
    rest: {},
    ...extra,
  } as BoardNode
}

function edge(id: string, from: string, to: string): BoardEdge {
  return { id, fromNode: from, toNode: to, rest: {} }
}

function board(nodes: BoardNode[], edges: BoardEdge[] = [], arrows: FreeArrow[] = []): Board {
  return { nodes, edges, arrows, rest: {} }
}

function ids(): () => string {
  let next = 0
  return () => `n${String(++next)}`
}

function isWhole(source: Board): boolean {
  const numbers = [
    ...source.nodes.flatMap((node) => [node.x, node.y, node.width, node.height]),
    ...source.arrows.flatMap((loose) =>
      [loose.from, loose.to].flatMap((end) => ('x' in end ? [end.x, end.y] : [])),
    ),
  ]
  return numbers.every((value) => Number.isInteger(value))
}

/** The board written and read back: what another device or Obsidian would see. */
function roundTrip(source: Board): Board {
  const parsed = parseBoard(formatBoard(source))
  if (!parsed.ok) throw new Error(parsed.problem)
  return parsed.board
}

describe('creating objects', () => {
  it('makes a sticky note, a free text and a shape around a point, in whole numbers', () => {
    const make = ids()
    let current = board([])
    for (const kind of ['sticky', 'text', 'shape'] as const) {
      const made = createObject(current, kind, { x: 100.4, y: -50.6 }, make)
      if (made === null) throw new Error('not made')
      current = made.board
    }
    expect(isWhole(current)).toBe(true)
    const [sticky, text, shape] = current.nodes
    expect(sticky).toMatchObject({
      type: 'text',
      text: '',
      width: STICKY_SIZES.m,
      height: STICKY_SIZES.m,
      color: '3',
      iztu: { kind: 'sticky', size: 'm' },
    })
    expect(text).toMatchObject({ type: 'text', iztu: { kind: 'text' } })
    expect(shape).toMatchObject({ type: 'text', iztu: { kind: 'shape', shape: 'rect' } })
    // Centred on the point; the next one made at the same point does not hide the first.
    expect((sticky?.x ?? 0) + (sticky?.width ?? 0) / 2).toBeCloseTo(100, 0)
    expect(text?.x).not.toBe(sticky?.x)
  })

  it('writes objects Obsidian shows as text and the Iztu reads back as they were', () => {
    const make = ids()
    let current = board([])
    for (const kind of ['sticky', 'text', 'shape'] as const) {
      const made = createObject(current, kind, { x: 0, y: 0 }, make)
      if (made === null) throw new Error('not made')
      current = setText(made.board, made.id, `Um ${kind}`)
    }
    const again = roundTrip(current)
    expect(again.nodes.map((node) => node.type)).toEqual(['text', 'text', 'text'])
    expect(again.nodes.map((node) => node.iztu?.kind)).toEqual(['sticky', 'text', 'shape'])
    expect(again.nodes.map((node) => (node.type === 'text' ? node.text : ''))).toEqual([
      'Um sticky',
      'Um text',
      'Um shape',
    ])
  })

  it('refuses to make more objects than a board holds', () => {
    const full = board(
      Array.from({ length: BOARD_LIMITS.objects }, (_, at) => note(`x${String(at)}`, at * 10)),
    )
    expect(createObject(full, 'sticky', { x: 0, y: 0 }, ids())).toBeNull()
    expect(duplicate(full, ['x0'], ids())).toBeNull()
  })
})

describe('arranging objects', () => {
  it('moves and resizes in whole numbers, and leaves locked objects where they are', () => {
    let current = board([note('a'), note('b', 300, 0, { iztu: { locked: true, rest: {} } })])
    current = moveBy(current, ['a', 'b'], 8.4, -40.6)
    expect(current.nodes.map((node) => [node.x, node.y])).toEqual([
      [8, -41],
      [300, 0],
    ])
    current = setGeometry(
      current,
      new Map([['a', { x: 10.5, y: 20.49, width: 150.7, height: 80.2 }]]),
    )
    expect(current.nodes[0]).toMatchObject({ x: 11, y: 20, width: 151, height: 80 })
    expect(isWhole(current)).toBe(true)
  })

  it('takes away objects with their arrows, never a locked one; loose arrows keep their place', () => {
    const current = board(
      [note('a'), note('b', 300), note('c', 600, 0, { iztu: { locked: true, rest: {} } })],
      [edge('ab', 'a', 'b'), edge('bc', 'b', 'c')],
      [{ id: 'free', from: { node: 'a', side: 'bottom' }, to: { x: 50, y: 400 } }],
    )
    const after = removeObjects(current, ['a', 'c'], [])
    expect(after.nodes.map((node) => node.id)).toEqual(['b', 'c'])
    expect(after.edges.map((each) => each.id)).toEqual(['bc'])
    // The loose arrow's end on a now stays where a's bottom was.
    expect(after.arrows).toEqual([{ id: 'free', from: { x: 100, y: 100 }, to: { x: 50, y: 400 } }])
    const arrowGone = removeObjects(current, [], ['ab', 'free'])
    expect(arrowGone.edges.map((each) => each.id)).toEqual(['bc'])
    expect(arrowGone.arrows).toEqual([])
  })

  it('duplicates objects beside themselves, with the arrows between them', () => {
    const current = board(
      [note('a'), note('b', 300), note('c', 600)],
      [edge('ab', 'a', 'b'), edge('bc', 'b', 'c')],
    )
    const made = duplicate(current, ['a', 'b'], ids())
    if (made === null) throw new Error('not made')
    expect(made.ids).toEqual(['n1', 'n2'])
    expect(made.board.nodes.slice(3).map((node) => [node.id, node.x, node.y])).toEqual([
      ['n1', 24, 24],
      ['n2', 324, 24],
    ])
    expect(made.board.edges.slice(2)).toEqual([
      { id: 'n3', fromNode: 'n1', toNode: 'n2', rest: {} },
    ])
  })

  it('brings objects to the front and sends them to the back, keeping their own order', () => {
    const current = board([note('a'), note('b'), note('c'), note('d')])
    expect(bringToFront(current, ['b', 'a']).nodes.map((node) => node.id)).toEqual([
      'c',
      'd',
      'a',
      'b',
    ])
    expect(sendToBack(current, ['d', 'c']).nodes.map((node) => node.id)).toEqual([
      'c',
      'd',
      'a',
      'b',
    ])
  })

  it('locks and unlocks', () => {
    const locked = setLocked(board([note('a')]), ['a'], true)
    expect(locked.nodes[0]?.iztu?.locked).toBe(true)
    const open = setLocked(locked, ['a'], false)
    expect(open.nodes[0]?.iztu?.locked).toBeUndefined()
    expect(roundTrip(open).nodes[0]?.iztu).toBeUndefined()
  })

  it('walks objects in reading order: rows from the top, each from the left', () => {
    const current = board([
      note('below', 0, 400),
      note('right', 500, 10),
      note('left', 0, 0),
      note('middle', 250, 30),
    ])
    expect(readingOrder(current)).toEqual(['left', 'middle', 'right', 'below'])
  })
})

describe('properties', () => {
  it('sets colour, size and shape where they apply', () => {
    const make = ids()
    const sticky = createObject(board([]), 'sticky', { x: 0, y: 0 }, make)
    if (sticky === null) throw new Error('not made')
    const shape = createObject(sticky.board, 'shape', { x: 500, y: 0 }, make)
    if (shape === null) throw new Error('not made')
    let current = setColor(shape.board, [sticky.id, shape.id], [], '6')
    expect(current.nodes.map((node) => node.color)).toEqual(['6', '6'])
    current = setColor(current, [shape.id], [], undefined)
    expect(current.nodes[1]?.color).toBeUndefined()
    current = setSize(current, [sticky.id, shape.id], 'l')
    expect(current.nodes[0]).toMatchObject({
      width: STICKY_SIZES.l,
      height: STICKY_SIZES.l,
      iztu: { size: 'l' },
    })
    expect(current.nodes[1]?.iztu?.size).toBeUndefined()
    current = setShape(current, [sticky.id, shape.id], 'diamond')
    expect(current.nodes[1]?.iztu?.shape).toBe('diamond')
    expect(current.nodes[0]?.iztu?.shape).toBeUndefined()
  })

  it('changes the text, never of a locked object', () => {
    const current = board([note('a'), note('b', 300, 0, { iztu: { locked: true, rest: {} } })])
    expect(setText(current, 'a', 'Novo').nodes[0]).toMatchObject({ text: 'Novo' })
    expect(setText(current, 'b', 'Novo')).toBe(current)
  })
})

describe('arrows', () => {
  it('joins two objects with an arrow and leaves one end loose on an empty point', () => {
    const make = ids()
    const current = board([note('a'), note('b', 400)])
    const joined = connect(current, { node: 'a', side: 'right' }, { node: 'b' }, make)
    if (joined === null) throw new Error('not made')
    expect(joined.board.edges).toEqual([
      { id: 'n1', fromNode: 'a', fromSide: 'right', toNode: 'b', rest: {} },
    ])
    const loose = connect(joined.board, { node: 'b', side: 'bottom' }, { x: 410.6, y: 300.2 }, make)
    if (loose === null) throw new Error('not made')
    expect(loose.board.arrows).toEqual([
      { id: 'n2', from: { node: 'b', side: 'bottom' }, to: { x: 411, y: 300 } },
    ])
    expect(connect(current, { node: 'a' }, { node: 'a' }, make)).toBeNull()
    // Read back, a loose arrow keeps a place for fields of later versions; nothing else changes.
    expect(roundTrip(loose.board).arrows).toEqual([{ ...loose.board.arrows[0], rest: {} }])
  })

  it('styles arrows and loose arrows: route, dash, ends and label', () => {
    const current = board(
      [note('a'), note('b', 400)],
      [edge('e', 'a', 'b')],
      [{ id: 'f', from: { x: 0, y: 0 }, to: { x: 100, y: 0 } }],
    )
    let styled = setArrowStyle(current, ['e', 'f'], {
      route: 'elbow',
      dash: true,
      ends: 'both',
      label: 'usa',
    })
    expect(styled.edges[0]).toMatchObject({
      fromEnd: 'arrow',
      label: 'usa',
      iztu: { route: 'elbow', dash: true },
    })
    expect(styled.arrows[0]).toMatchObject({
      fromEnd: 'arrow',
      route: 'elbow',
      dash: true,
      label: 'usa',
    })
    styled = setArrowStyle(styled, ['e'], { ends: 'none', dash: false, label: '' })
    expect(styled.edges[0]?.toEnd).toBe('none')
    expect(styled.edges[0]?.fromEnd).toBeUndefined()
    expect(styled.edges[0]?.label).toBeUndefined()
    expect(styled.edges[0]?.iztu?.dash).toBeUndefined()
    styled = setArrowStyle(styled, ['e'], { ends: 'end' })
    expect(styled.edges[0]?.toEnd).toBeUndefined()
    expect(arrowsOf(styled).map((each) => each.id)).toEqual(['e', 'f'])
  })
})

describe('copying and pasting', () => {
  it('pastes a copy with new ids where it is asked, arrows following their objects', () => {
    const source = board(
      [note('a', 0, 0), note('b', 300, 0), note('c', 600, 0)],
      [edge('ab', 'a', 'b'), edge('bc', 'b', 'c')],
      [{ id: 'f', from: { node: 'b' }, to: { x: 300, y: 400 } }],
    )
    const clip = copyOf(source, ['a', 'b'], ['f'])
    expect(clip.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(clip.edges.map((each) => each.id)).toEqual(['ab'])
    const target = board([note('a', 900, 900)])
    // The copy's box (0,0 to 500,400) is centred on the point.
    const pasted = pasteInto(target, roundTrip(clip), { x: 1000, y: 1000 }, ids())
    if (pasted === null) throw new Error('not pasted')
    expect(pasted.ids).toEqual(['n1', 'n2'])
    expect(pasted.board.nodes.map((node) => [node.id, node.x, node.y])).toEqual([
      ['a', 900, 900],
      ['n1', 750, 800],
      ['n2', 1050, 800],
    ])
    expect(pasted.board.edges).toEqual([{ id: 'n3', fromNode: 'n1', toNode: 'n2', rest: {} }])
    expect(pasted.board.arrows).toMatchObject([
      { id: 'n4', from: { node: 'n2' }, to: { x: 1050, y: 1200 } },
    ])
    expect(isWhole(pasted.board)).toBe(true)
  })

  it('pastes beside the copy when no point is asked', () => {
    const source = board([note('a', 10, 10)])
    const pasted = pasteInto(source, copyOf(source, ['a'], []), null, ids())
    expect(pasted?.board.nodes[1]).toMatchObject({ id: 'n1', x: 34, y: 34 })
  })
})
