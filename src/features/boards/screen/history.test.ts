import { describe, expect, it } from 'vitest'
import type { Board, BoardEdge, BoardNode } from '@/vault/board-format'
import {
  EMPTY_HISTORY,
  HISTORY_LIMIT,
  TYPING_PAUSE_MS,
  canRedo,
  canUndo,
  record,
  redo,
  undo,
  type History,
} from './history'

// Undo and redo on a board: one step per gesture, typing grouped by pauses, at most 200 steps,
// and never undoing what came from another device (a join, a reload): a step puts back only the
// objects it changed, and only while they are still as it left them.

function note(id: string, text: string, x = 0, y = 0): BoardNode {
  return { id, type: 'text', text, x, y, width: 200, height: 120, rest: {} }
}

function arrow(id: string, from: string, to: string): BoardEdge {
  return { id, fromNode: from, toNode: to, rest: {} }
}

function board(nodes: BoardNode[], edges: BoardEdge[] = []): Board {
  return { nodes, edges, arrows: [], rest: {} }
}

/** The board with one node replaced by a changed copy (a new object, as an edit makes). */
function edit(source: Board, id: string, change: Partial<BoardNode>): Board {
  return {
    ...source,
    nodes: source.nodes.map((node) =>
      node.id === id ? ({ ...node, ...change } as BoardNode) : node,
    ),
  }
}

function texts(source: Board): string[] {
  return source.nodes.map((node) => (node.type === 'text' ? node.text : ''))
}

function positions(source: Board): [string, number, number][] {
  return source.nodes.map((node) => [node.id, node.x, node.y])
}

/** Undoes and returns the board, failing the test when nothing was undone. */
function undone(history: History, current: Board): { history: History; board: Board } {
  const result = undo(history, current)
  if (result.board === null) throw new Error('nothing was undone')
  return { history: result.history, board: result.board }
}

function redone(history: History, current: Board): { history: History; board: Board } {
  const result = redo(history, current)
  if (result.board === null) throw new Error('nothing was redone')
  return { history: result.history, board: result.board }
}

describe('history of a board', () => {
  it('undoes and redoes a change, step by step', () => {
    const first = board([note('a', 'A'), note('b', 'B', 300)])
    const moved = edit(first, 'a', { x: 40, y: 80 })
    const history = record(EMPTY_HISTORY, first, moved, { at: 0 })
    expect(canUndo(history)).toBe(true)
    expect(canRedo(history)).toBe(false)

    const back = undone(history, moved)
    expect(positions(back.board)).toEqual(positions(first))
    expect(canUndo(back.history)).toBe(false)
    expect(canRedo(back.history)).toBe(true)

    const again = redone(back.history, back.board)
    expect(positions(again.board)).toEqual(positions(moved))
    expect(canRedo(again.history)).toBe(false)
  })

  it('records nothing for a change that changes nothing', () => {
    const first = board([note('a', 'A')])
    expect(record(EMPTY_HISTORY, first, first, { at: 0 })).toBe(EMPTY_HISTORY)
    expect(record(EMPTY_HISTORY, first, { ...first }, { at: 0 })).toBe(EMPTY_HISTORY)
  })

  it('forgets what could be redone once something new is done', () => {
    const first = board([note('a', 'A')])
    const second = edit(first, 'a', { x: 10 })
    const history = record(EMPTY_HISTORY, first, second, { at: 0 })
    const back = undone(history, second)
    const other = edit(back.board, 'a', { text: 'Outro' })
    const after = record(back.history, back.board, other, { at: 10 })
    expect(canRedo(after)).toBe(false)
    expect(redo(after, other).board).toBeNull()
  })

  it('makes one step of a gesture that moves many objects', () => {
    const first = board([note('a', 'A'), note('b', 'B', 300), note('c', 'C', 600)])
    let moved = edit(first, 'a', { x: 8 })
    moved = edit(moved, 'b', { x: 308 })
    moved = edit(moved, 'c', { x: 608 })
    const history = record(EMPTY_HISTORY, first, moved, { at: 0 })
    const back = undone(history, moved)
    expect(positions(back.board)).toEqual(positions(first))
    expect(canUndo(back.history)).toBe(false)
  })

  it('groups typing in one object until a pause of a second', () => {
    const empty = board([note('a', ''), note('b', '', 300)])
    let history: History = EMPTY_HISTORY
    let current = empty
    const type = (id: string, text: string, at: number) => {
      const next = edit(current, id, { text })
      history = record(history, current, next, { at, group: `text:${id}` })
      current = next
    }
    type('a', 'O', 0)
    type('a', 'Ol', 300)
    type('a', 'Olá', 900)
    // A pause longer than a second: the next letters are a step of their own.
    type('a', 'Olá m', 900 + TYPING_PAUSE_MS + 1)
    type('a', 'Olá mundo', 2200)
    // Another object is another step, however soon.
    type('b', 'X', 2300)

    let back = undone(history, current)
    expect(texts(back.board)).toEqual(['Olá mundo', ''])
    back = undone(back.history, back.board)
    expect(texts(back.board)).toEqual(['Olá', ''])
    back = undone(back.history, back.board)
    expect(texts(back.board)).toEqual(['', ''])
    expect(canUndo(back.history)).toBe(false)
  })

  it('keeps the last 200 steps', () => {
    let current = board([note('a', 'A')])
    let history: History = EMPTY_HISTORY
    for (let step = 1; step <= HISTORY_LIMIT + 5; step++) {
      const next = edit(current, 'a', { x: step })
      history = record(history, current, next, { at: step * 10_000 })
      current = next
    }
    let count = 0
    for (let result = undo(history, current); result.board !== null;) {
      history = result.history
      current = result.board
      count++
      result = undo(history, current)
    }
    expect(count).toBe(HISTORY_LIMIT)
    expect(current.nodes[0]?.x).toBe(5)
  })

  it('puts back a deleted object where it was, with its arrows', () => {
    const first = board(
      [note('a', 'A'), note('b', 'B', 300), note('c', 'C', 600)],
      [arrow('e1', 'a', 'b'), arrow('e2', 'b', 'c')],
    )
    const deleted = board([note('a', 'A'), note('c', 'C', 600)])
    const history = record(EMPTY_HISTORY, first, deleted, { at: 0 })
    const back = undone(history, deleted)
    expect(back.board.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c'])
    expect(back.board.edges.map((edge) => edge.id)).toEqual(['e1', 'e2'])
  })

  it('undoes a change to the order of objects', () => {
    const first = board([note('a', 'A'), note('b', 'B'), note('c', 'C')])
    const [a, b, c] = first.nodes
    if (a === undefined || b === undefined || c === undefined) throw new Error('three notes')
    const front = board([b, c, a])
    const history = record(EMPTY_HISTORY, first, front, { at: 0 })
    // Another device added an object in the meantime: it stays where it came.
    const joined = board([...front.nodes, note('d', 'D')])
    const back = undone(history, joined)
    expect(back.board.nodes.map((node) => node.id)).toEqual(['a', 'b', 'c', 'd'])
    const again = redone(back.history, back.board)
    expect(again.board.nodes.map((node) => node.id)).toEqual(['b', 'c', 'a', 'd'])
  })

  describe('after a change from another device was joined', () => {
    it('undoes only what this device did; the other device’s changes stay', () => {
      const first = board([note('a', 'A'), note('b', 'B', 300), note('c', 'C', 600)])
      const mine = edit(first, 'a', { x: 50 })
      const history = record(EMPTY_HISTORY, first, mine, { at: 0 })
      // The join brings b moved, c with a new text and a new object d; it is a new board, made
      // of new objects (the join builds them again), with mine as it was.
      let joined = edit(mine, 'b', { x: 999 })
      joined = edit(joined, 'c', { text: 'De lá' })
      joined = { ...joined, nodes: [...joined.nodes.map((node) => ({ ...node })), note('d', 'D')] }

      const back = undone(history, joined)
      expect(positions(back.board)).toEqual([
        ['a', 0, 0],
        ['b', 999, 0],
        ['c', 600, 0],
        ['d', 0, 0],
      ])
      expect(texts(back.board)).toEqual(['A', 'B', 'De lá', 'D'])

      const again = redone(back.history, back.board)
      expect(positions(again.board)[0]).toEqual(['a', 50, 0])
      expect(texts(again.board)).toEqual(['A', 'B', 'De lá', 'D'])
    })

    it('leaves an object the other device changed after this step', () => {
      const first = board([note('a', 'A'), note('b', 'B', 300)])
      const mine = edit(first, 'a', { text: 'Meu' })
      let history = record(EMPTY_HISTORY, first, mine, { at: 0 })
      const second = edit(mine, 'b', { x: 400 })
      history = record(history, mine, second, { at: 5000 })
      // The other device changed a afterwards: the step that changed a no longer applies.
      const joined = edit(second, 'a', { text: 'Deles' })

      const back = undone(history, joined)
      expect(positions(back.board)[1]).toEqual(['b', 300, 0])
      expect(texts(back.board)).toEqual(['Deles', 'B'])
      // Nothing left that applies: the step of a is skipped, not undone over their text, and
      // forgotten, so Desfazer has nothing left to offer.
      const rest = undo(back.history, back.board)
      expect(rest.board).toBeNull()
      expect(canUndo(rest.history)).toBe(false)
    })

    it('does not bring back an object the other device deleted', () => {
      const first = board([note('a', 'A'), note('b', 'B', 300)])
      const mine = edit(first, 'a', { x: 20 })
      const history = record(EMPTY_HISTORY, first, mine, { at: 0 })
      const joined = board(mine.nodes.slice(1, 2))
      expect(undo(history, joined).board).toBeNull()
    })

    it('keeps an object it would take away while an arrow of the other device points to it', () => {
      const first = board([note('a', 'A')])
      const created = board([note('a', 'A'), note('n', 'Novo', 300)])
      const history = record(EMPTY_HISTORY, first, created, { at: 0 })
      const joined = { ...created, edges: [arrow('x', 'a', 'n')] }
      expect(undo(history, joined).board).toBeNull()
    })
  })
})
