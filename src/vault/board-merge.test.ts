import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  boardKey,
  formatBoard,
  parseBoard,
  type Board,
  type BoardEdge,
  type BoardNode,
  type FreeArrow,
} from './board-format'
import { mergeBoards } from './board-merge'

// Small boards written by hand: a, b, c… are sticky notes 200×100 on a line.

function note(id: string, text: string, x = 0, y = 0, extra: Partial<BoardNode> = {}): BoardNode {
  return { id, type: 'text', text, x, y, width: 200, height: 100, rest: {}, ...extra } as BoardNode
}

function link(
  id: string,
  fromNode: string,
  toNode: string,
  extra: Partial<BoardEdge> = {},
): BoardEdge {
  return { id, fromNode, toNode, rest: {}, ...extra }
}

function board(
  nodes: BoardNode[],
  edges: BoardEdge[] = [],
  arrows: FreeArrow[] = [],
  rest = {},
): Board {
  return { nodes, edges, arrows, rest }
}

function change(source: Board, id: string, patch: Partial<BoardNode>): Board {
  return {
    ...source,
    nodes: source.nodes.map((item) =>
      item.id === id ? ({ ...item, ...patch } as BoardNode) : item,
    ),
  }
}

function without(source: Board, id: string): Board {
  return {
    ...source,
    nodes: source.nodes.filter((item) => item.id !== id),
    edges: source.edges.filter((edge) => edge.fromNode !== id && edge.toNode !== id),
  }
}

function texts(result: Board): string[] {
  return result.nodes.map((item) => (item.type === 'text' ? item.text : item.type))
}

function byId(result: Board, id: string): BoardNode | undefined {
  return result.nodes.find((item) => item.id === id)
}

const BASE = board(
  [note('a', 'A', 0), note('b', 'B', 300), note('c', 'C', 600)],
  [link('ab', 'a', 'b'), link('bc', 'b', 'c')],
)

describe('joining two versions of a board (three-way, object by object)', () => {
  it('takes a change made on one side only, from either side', () => {
    const mine = change(BASE, 'a', { x: 50 })
    const theirs = change(BASE, 'b', { text: 'B de lá' })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(byId(joined, 'a')).toMatchObject({ x: 50, text: 'A' })
    expect(byId(joined, 'b')).toMatchObject({ x: 300, text: 'B de lá' })
    expect(texts(joined)).toEqual(['A', 'B de lá', 'C'])
    expect(doubled).toEqual([])

    const onlyTheirs = mergeBoards(BASE, BASE, theirs)
    expect(boardKey(onlyTheirs.board)).toBe(boardKey(theirs))
    const onlyMine = mergeBoards(BASE, mine, BASE)
    expect(boardKey(onlyMine.board)).toBe(boardKey(mine))
  })

  it('takes the same change made on both sides once', () => {
    const same = change(BASE, 'a', { text: 'Igual', x: 10 })
    const { board: joined, doubled } = mergeBoards(BASE, same, same)
    expect(texts(joined)).toEqual(['Igual', 'B', 'C'])
    expect(byId(joined, 'a')).toMatchObject({ x: 10 })
    expect(doubled).toEqual([])
  })

  // Focus of the review, item 2: only the position on one side, only the text on the other.
  it('joins the position changed on one side with the text changed on the other, without doubling', () => {
    const mine = change(BASE, 'a', { x: 120, y: 40 })
    const theirs = change(BASE, 'a', { text: 'A revisto' })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(joined.nodes).toHaveLength(3)
    expect(byId(joined, 'a')).toMatchObject({ x: 120, y: 40, text: 'A revisto' })
    expect(doubled).toEqual([])
  })

  // Focus of the review, item 2: the same object changed in the same field on both devices.
  it('keeps mine and a copy of theirs, 40 px off with a new id, when both changed the same field', () => {
    const mine = change(BASE, 'a', { text: 'A meu' })
    const theirs = change(BASE, 'a', { text: 'A deles', color: '2' })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A meu', 'A deles', 'B', 'C'])
    // Mine keeps the field both changed, and takes the field only they changed.
    expect(joined.nodes[0]).toMatchObject({ id: 'a', text: 'A meu', color: '2', x: 0, y: 0 })
    const copy = joined.nodes[1]
    expect(copy).toMatchObject({
      text: 'A deles',
      color: '2',
      x: 40,
      y: 40,
      width: 200,
      height: 100,
    })
    expect(copy?.id).not.toBe('a')
    expect(doubled).toEqual([copy?.id])
    // The arrows stay on the original.
    expect(joined.edges.map((edge) => [edge.fromNode, edge.toNode])).toEqual([
      ['a', 'b'],
      ['b', 'c'],
    ])
  })

  // Owner's rule (2026-12-19): a note dragged on two devices must not turn into two notes.
  it('keeps my position, with no copy, when both sides moved the same object', () => {
    const mine = change(BASE, 'b', { x: 310, y: 20 })
    const theirs = change(BASE, 'b', { x: 290, y: -20 })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(joined.nodes.map((item) => [item.id, item.x, item.y])).toEqual([
      ['a', 0, 0],
      ['b', 310, 20],
      ['c', 600, 0],
    ])
    expect(doubled).toEqual([])
  })

  it('keeps my size, with no copy, when both sides resized the same object', () => {
    const mine = change(BASE, 'b', { width: 260, height: 140 })
    const theirs = change(BASE, 'b', { width: 180 })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(joined.nodes).toHaveLength(3)
    expect(byId(joined, 'b')).toMatchObject({ width: 260, height: 140, text: 'B' })
    expect(doubled).toEqual([])
  })

  it('keeps my position and size and takes their text when only the geometry clashed', () => {
    const mine = change(BASE, 'b', { x: 310, width: 260 })
    const theirs = change(BASE, 'b', { x: 290, width: 180, text: 'B de lá' })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(joined.nodes).toHaveLength(3)
    expect(byId(joined, 'b')).toMatchObject({ x: 310, width: 260, text: 'B de lá' })
    expect(doubled).toEqual([])
  })

  it('still copies theirs, with their position, when the text clashed as well as the position', () => {
    const mine = change(BASE, 'b', { x: 310, text: 'B meu' })
    const theirs = change(BASE, 'b', { x: 290, text: 'B deles' })
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A', 'B meu', 'B deles', 'C'])
    expect(byId(joined, 'b')).toMatchObject({ x: 310, text: 'B meu' })
    expect(doubled).toHaveLength(1)
    expect(byId(joined, doubled[0] ?? '')).toMatchObject({ x: 330, y: 40, text: 'B deles' })
  })

  it('still copies theirs when only a field the Iztu writes clashed beside the position', () => {
    const base = board([note('a', 'A', 0, 0, { iztu: { kind: 'sticky', size: 's', rest: {} } })])
    const mine = change(base, 'a', { x: 10, iztu: { kind: 'sticky', size: 'l', rest: {} } })
    const theirs = change(base, 'a', { x: 20, iztu: { kind: 'sticky', size: 'm', rest: {} } })
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.nodes).toHaveLength(2)
    expect(doubled).toHaveLength(1)
  })

  it('keeps one object, at my position, when both sides added it alike in different places', () => {
    const mine = { ...BASE, nodes: [...BASE.nodes, note('n', 'Novo', 0, 300)] }
    const theirs = { ...BASE, nodes: [...BASE.nodes, note('n', 'Novo', 500, 300)] }
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A', 'B', 'C', 'Novo'])
    expect(byId(joined, 'n')).toMatchObject({ x: 0, y: 300 })
    expect(doubled).toEqual([])
  })

  it('keeps what one side changed and the other deleted, from either side', () => {
    const changedHere = change(BASE, 'c', { text: 'C meu' })
    const deletedThere = without(BASE, 'c')
    expect(texts(mergeBoards(BASE, changedHere, deletedThere).board)).toEqual(['A', 'B', 'C meu'])

    const deletedHere = without(BASE, 'c')
    const changedThere = change(BASE, 'c', { text: 'C deles' })
    expect(texts(mergeBoards(BASE, deletedHere, changedThere).board)).toEqual(['A', 'B', 'C deles'])
  })

  it('deletes what one side deleted and the other left as it was, from either side', () => {
    expect(texts(mergeBoards(BASE, without(BASE, 'b'), BASE).board)).toEqual(['A', 'C'])
    expect(texts(mergeBoards(BASE, BASE, without(BASE, 'b')).board)).toEqual(['A', 'C'])
  })

  it('takes away the arrows to an object that is gone, even arrows the other side added', () => {
    const mine = without(BASE, 'c')
    const theirs = { ...BASE, edges: [...BASE.edges, link('ca', 'c', 'a', { label: 'volta' })] }
    const { board: joined } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A', 'B'])
    expect(joined.edges.map((edge) => edge.id)).toEqual(['ab'])

    // And the other way round: they deleted the object, I added an arrow to it.
    const mineWithArrow = { ...BASE, edges: [...BASE.edges, link('ac', 'a', 'c')] }
    const joinedBack = mergeBoards(BASE, mineWithArrow, without(BASE, 'c')).board
    expect(joinedBack.edges.map((edge) => edge.id)).toEqual(['ab'])
  })

  it('follows my order, and puts what is new from theirs at the end in their order', () => {
    const [a, b, c] = BASE.nodes
    if (a === undefined || b === undefined || c === undefined) throw new Error('three nodes')
    const mine = { ...BASE, nodes: [c, a, b, note('m', 'M')] }
    const theirs = { ...BASE, nodes: [b, a, c, note('t1', 'T1'), note('t2', 'T2')] }
    expect(texts(mergeBoards(BASE, mine, theirs).board)).toEqual(['C', 'A', 'B', 'M', 'T1', 'T2'])
  })

  it('keeps what each side added', () => {
    const mine = {
      ...BASE,
      nodes: [...BASE.nodes, note('m', 'Meu')],
      edges: [...BASE.edges, link('am', 'a', 'm')],
    }
    const theirs = {
      ...BASE,
      nodes: [...BASE.nodes, note('t', 'Deles')],
      edges: [...BASE.edges, link('at', 'a', 't')],
    }
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A', 'B', 'C', 'Meu', 'Deles'])
    expect(joined.edges.map((edge) => edge.id)).toEqual(['ab', 'bc', 'am', 'at'])
    expect(doubled).toEqual([])
  })

  it('keeps both when the two sides added an object with the same id but different content', () => {
    const mine = { ...BASE, nodes: [...BASE.nodes, note('n', 'Meu novo')] }
    const theirs = { ...BASE, nodes: [...BASE.nodes, note('n', 'Novo deles')] }
    const { board: joined, doubled } = mergeBoards(BASE, mine, theirs)
    expect(texts(joined)).toEqual(['A', 'B', 'C', 'Meu novo', 'Novo deles'])
    expect(doubled).toHaveLength(1)
  })

  it('doubles an arrow whose label both sides changed, and keeps both labels', () => {
    const relabel = (label: string): Board => ({
      ...BASE,
      edges: BASE.edges.map((edge) => (edge.id === 'ab' ? { ...edge, label } : edge)),
    })
    const { board: joined, doubled } = mergeBoards(BASE, relabel('meu'), relabel('deles'))
    expect(joined.edges.map((edge) => [edge.fromNode, edge.toNode, edge.label])).toEqual([
      ['a', 'b', 'meu'],
      ['a', 'b', 'deles'],
      ['b', 'c', undefined],
    ])
    expect(doubled).toEqual([joined.edges[1]?.id])
  })

  it('turns a loose arrow on a deleted object into a loose end where the object last was', () => {
    const arrow: FreeArrow = { id: 'f', from: { node: 'b', side: 'right' }, to: { x: 900, y: 900 } }
    const centred: FreeArrow = { id: 'g', from: { x: 0, y: 0 }, to: { node: 'b' } }
    const base = { ...BASE, arrows: [arrow, centred] }
    const { board: joined } = mergeBoards(base, without(base, 'b'), base)
    expect(joined.arrows).toEqual([
      { ...arrow, from: { x: 500, y: 50 } },
      { ...centred, to: { x: 400, y: 50 } },
    ])
  })

  it('places a loose end on the side of the object it was on, and drops an end with no object anywhere', () => {
    const ends: FreeArrow[] = (['top', 'bottom', 'left'] as const).map((side) => ({
      id: side,
      from: { node: 'b', side },
      to: { x: 0, y: 0 },
    }))
    const nowhere: FreeArrow = { id: 'nada', from: { node: 'fantasma' }, to: { x: 0, y: 0 } }
    const base = { ...BASE, arrows: ends }
    const mine = { ...without(base, 'b'), arrows: [...ends, nowhere] }
    const { board: joined } = mergeBoards(base, mine, base)
    expect(joined.arrows.map((arrow) => [arrow.id, arrow.from])).toEqual([
      ['top', { x: 400, y: 0 }],
      ['bottom', { x: 400, y: 100 }],
      ['left', { x: 300, y: 50 }],
    ])
  })

  it('joins an arrow changed in different fields on each side, its Iztu fields included', () => {
    const base: Board = {
      ...BASE,
      edges: [link('ab', 'a', 'b', { fromSide: 'right', iztu: { route: 'curve', rest: {} } })],
    }
    const mine: Board = {
      ...base,
      edges: [
        link('ab', 'a', 'b', {
          fromSide: 'right',
          label: 'meu',
          iztu: { route: 'curve', rest: {} },
        }),
      ],
    }
    const theirs: Board = {
      ...base,
      edges: [
        link('ab', 'a', 'b', {
          fromSide: 'right',
          color: '4',
          iztu: { route: 'elbow', rest: { peso: 2 } },
        }),
      ],
    }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.edges).toEqual([
      {
        id: 'ab',
        fromNode: 'a',
        fromSide: 'right',
        toNode: 'b',
        color: '4',
        label: 'meu',
        iztu: { route: 'elbow', rest: { peso: 2 } },
        rest: {},
      },
    ])
    expect(doubled).toEqual([])
  })

  it('joins loose arrows like the others, and doubles one both sides changed alike', () => {
    const arrow: FreeArrow = {
      id: 'f',
      from: { x: 10, y: 10 },
      to: { node: 'a', side: 'top' },
      label: 'base',
    }
    const base = { ...BASE, arrows: [arrow] }
    const mine = { ...base, arrows: [{ ...arrow, label: 'meu', dash: true }] }
    const theirs = {
      ...base,
      arrows: [{ ...arrow, label: 'deles', color: '1' as const, rest: { peso: 1 } }],
    }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.arrows).toEqual([
      {
        id: 'f',
        from: { x: 10, y: 10 },
        to: { node: 'a', side: 'top' },
        color: '1',
        label: 'meu',
        dash: true,
        rest: { peso: 1 },
      },
      { ...theirs.arrows[0], id: doubled[0], from: { x: 50, y: 50 } },
    ])
  })

  it('keeps my points, with no copy, when both sides moved the same loose arrow', () => {
    const arrow: FreeArrow = { id: 'f', from: { x: 10, y: 10 }, to: { x: 200, y: 10 } }
    const base = { ...BASE, arrows: [arrow] }
    const mine = { ...base, arrows: [{ ...arrow, from: { x: 30, y: 30 }, to: { x: 260, y: 40 } }] }
    const theirs = { ...base, arrows: [{ ...arrow, from: { x: -5, y: 0 }, to: { x: 180, y: 0 } }] }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.arrows).toEqual(mine.arrows)
    expect(doubled).toEqual([])
  })

  it('takes their label on a loose arrow whose points both sides moved', () => {
    const arrow: FreeArrow = { id: 'f', from: { x: 10, y: 10 }, to: { x: 200, y: 10 } }
    const base = { ...BASE, arrows: [arrow] }
    const mine = { ...base, arrows: [{ ...arrow, to: { x: 260, y: 40 } }] }
    const theirs = { ...base, arrows: [{ ...arrow, to: { x: 180, y: 0 }, label: 'de lá' }] }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.arrows).toEqual([{ ...arrow, to: { x: 260, y: 40 }, label: 'de lá' }])
    expect(doubled).toEqual([])
  })

  it('still copies a loose arrow when one side tied an end to an object and the other moved it', () => {
    const arrow: FreeArrow = { id: 'f', from: { x: 10, y: 10 }, to: { x: 200, y: 10 } }
    const base = { ...BASE, arrows: [arrow] }
    const mine = { ...base, arrows: [{ ...arrow, to: { node: 'b', side: 'left' as const } }] }
    const theirs = { ...base, arrows: [{ ...arrow, to: { x: 180, y: 0 } }] }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.arrows).toHaveLength(2)
    expect(joined.arrows[0]).toEqual(mine.arrows[0])
    expect(doubled).toEqual([joined.arrows[1]?.id])
  })

  it('joins unknown fields key by key, on objects and at the top of the file', () => {
    const base = board(
      [note('a', 'A', 0, 0, { rest: { styleAttributes: { shape: 'pill' } } })],
      [],
      [],
      {
        metadata: { version: '1.0' },
      },
    )
    const mine: Board = {
      ...change(base, 'a', { x: 99 }),
      rest: { metadata: { version: '1.0' }, mine: true },
    }
    const theirs: Board = {
      ...change(base, 'a', { rest: { styleAttributes: { shape: 'diamond' } } }),
      rest: { metadata: { version: '2.0' } },
    }
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.nodes).toEqual([
      note('a', 'A', 99, 0, { rest: { styleAttributes: { shape: 'diamond' } } }),
    ])
    expect(joined.rest).toEqual({ metadata: { version: '2.0' }, mine: true })
    expect(doubled).toEqual([])
  })

  it('joins the fields only the Iztu writes like any other', () => {
    const base = board([note('a', 'A', 0, 0, { iztu: { kind: 'sticky', size: 's', rest: {} } })])
    const mine = change(base, 'a', { iztu: { kind: 'sticky', size: 'l', rest: {} } })
    const theirs = change(base, 'a', {
      iztu: { kind: 'sticky', size: 's', locked: true, rest: {} },
    })
    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(joined.nodes[0]?.iztu).toEqual({ kind: 'sticky', size: 'l', locked: true, rest: {} })
    expect(doubled).toEqual([])
  })

  it('gives the same result every time for the same three versions', () => {
    const mine = change(BASE, 'a', { text: 'A meu' })
    const theirs = change(BASE, 'a', { text: 'A deles' })
    const first = mergeBoards(BASE, mine, theirs)
    const second = mergeBoards(BASE, mine, theirs)
    expect(second).toEqual(first)
  })

  it('keeps my byte order mark', () => {
    expect(mergeBoards(BASE, { ...BASE, bom: true }, BASE).board.bom).toBe(true)
    expect(mergeBoards(BASE, BASE, BASE).board.bom).toBeUndefined()
  })
})

describe('joining a board made in Obsidian, edited on two devices', () => {
  // Focus of the review, item 2: nothing either device did is lost.
  it('loses nothing either side did', () => {
    const text = readFileSync(new URL('./testing/boards/obsidian.canvas', import.meta.url), 'utf8')
    const parsed = parseBoard(text)
    if (!parsed.ok) throw new Error(parsed.problem)
    const base = parsed.board
    const BFS = '0f1e2d3c4b5a6978'
    const DFS = '1122334455667788'
    const FILE = '99aabbccddeeff00'
    const LINK = '8899aabbccddeeff'

    // This computer: moves BFS, rewrites DFS, deletes the link, adds a note.
    let mine = change(base, BFS, { x: -400 })
    mine = change(mine, DFS, { text: 'DFS: pilha (meu texto).' })
    mine = without(mine, LINK)
    mine = { ...mine, nodes: [...mine.nodes, note('meu-novo', 'Novo daqui', 0, 400)] }

    // The other one: rewrites BFS, rewrites DFS too, recolors the file, adds a note and an arrow.
    let theirs = change(base, BFS, { text: '# BFS\n\nFila.' })
    theirs = change(theirs, DFS, { text: 'DFS: recursão (texto de lá).' })
    theirs = change(theirs, FILE, { color: '#00aa55' })
    theirs = {
      ...theirs,
      nodes: [...theirs.nodes, note('deles-novo', 'Novo de lá', 300, 400)],
      edges: [...theirs.edges, link('nova', FILE, 'deles-novo')],
    }

    const { board: joined, doubled } = mergeBoards(base, mine, theirs)
    expect(byId(joined, BFS)).toMatchObject({ x: -400, text: '# BFS\n\nFila.' })
    expect(byId(joined, DFS)).toMatchObject({ text: 'DFS: pilha (meu texto).' })
    expect(doubled).toHaveLength(1)
    expect(byId(joined, doubled[0] ?? '')).toMatchObject({
      text: 'DFS: recursão (texto de lá).',
      x: 80,
      y: -220,
    })
    expect(byId(joined, FILE)).toMatchObject({ color: '#00aa55' })
    expect(byId(joined, LINK)).toBeUndefined()
    expect(texts(joined).filter((item) => item.startsWith('Novo'))).toEqual([
      'Novo daqui',
      'Novo de lá',
    ])
    expect(joined.edges.map((edge) => edge.id)).toEqual([
      'e0e1e2e3e4e5e6e7',
      'f0f1f2f3f4f5f6f7',
      'nova',
    ])

    // What is written reads back as the same board.
    const reread = parseBoard(formatBoard(joined))
    if (!reread.ok) throw new Error(reread.problem)
    expect(boardKey(reread.board)).toBe(boardKey(joined))
  })
})
