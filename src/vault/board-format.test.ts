import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BOARD_LIMITS,
  boardKey,
  formatBoard,
  isBoardPath,
  parseBoard,
  type Board,
  type BoardNode,
  type BoardProblem,
} from './board-format'
import { bigBoardText } from './testing/boards/big'

function fixture(name: string): string {
  return readFileSync(new URL(`./testing/boards/${name}`, import.meta.url), 'utf8')
}

const OBSIDIAN = fixture('obsidian.canvas')
const FOREIGN = fixture('foreign.canvas')
const IZTU = fixture('iztu.canvas')
const BROKEN = fixture('broken.canvas')
const BOM = String.fromCharCode(0xfeff)

/** The board in `text`; fails the test when it does not read. */
function read(text: string): Board {
  const result = parseBoard(text)
  if (!result.ok) throw new Error(`expected a board, got ${result.problem}`)
  return result.board
}

function problemOf(text: string): BoardProblem | 'none' {
  const result = parseBoard(text)
  return result.ok ? 'none' : result.problem
}

function node(board: Board, id: string): BoardNode {
  const found = board.nodes.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`no node ${id}`)
  return found
}

/** `text` with every node at `id` moved by `dx`, as an edit in the app would. */
function moved(board: Board, id: string, dx: number): Board {
  return {
    ...board,
    nodes: board.nodes.map((item) => (item.id === id ? { ...item, x: item.x + dx } : item)),
  }
}

/** A canvas text in the stable layout, from one-line node and edge objects. */
function canvas(nodes: string[], edges: string[] = [], tail: string[] = []): string {
  const list = (key: string, lines: string[]): string =>
    lines.length === 0
      ? `\t"${key}":[]`
      : `\t"${key}":[\n${lines.map((line) => `\t\t${line}`).join(',\n')}\n\t]`
  return `{\n${[list('nodes', nodes), list('edges', edges), ...tail.map((line) => `\t${line}`)].join(',\n')}\n}\n`
}

describe('reading and writing a board made in Obsidian', () => {
  it('gives a file already in the stable layout back byte for byte', () => {
    expect(formatBoard(read(OBSIDIAN))).toBe(OBSIDIAN)
  })

  it('reads every kind of object JSON Canvas has', () => {
    const board = read(OBSIDIAN)
    expect(board.nodes.map((item) => [item.id, item.type])).toEqual([
      ['5a0c1e7f3b9d2468', 'group'],
      ['0f1e2d3c4b5a6978', 'text'],
      ['1122334455667788', 'text'],
      ['99aabbccddeeff00', 'file'],
      ['8899aabbccddeeff', 'link'],
      ['7766554433221100', 'group'],
    ])
    expect(node(board, '0f1e2d3c4b5a6978')).toMatchObject({
      text: '# BFS\n\nVisita por camadas, com **fila**.',
      x: -420,
      y: -260,
      width: 320,
      height: 180,
      color: '4',
    })
    expect(node(board, '99aabbccddeeff00')).toMatchObject({
      file: 'notes/Grafos/Dijkstra.md',
      subpath: '#Complexidade',
    })
    expect(node(board, '8899aabbccddeeff')).toMatchObject({ url: 'https://example.com/grafos' })
    expect(node(board, '7766554433221100')).toMatchObject({
      label: 'Imagens',
      background: 'attachments/grade.png',
      backgroundStyle: 'repeat',
      color: '6',
    })
    expect(board.edges).toEqual([
      {
        id: 'e0e1e2e3e4e5e6e7',
        fromNode: '0f1e2d3c4b5a6978',
        fromSide: 'right',
        toNode: '1122334455667788',
        toSide: 'left',
        label: 'compara',
        rest: {},
      },
      {
        id: 'f0f1f2f3f4f5f6f7',
        fromNode: '0f1e2d3c4b5a6978',
        fromSide: 'bottom',
        fromEnd: 'none',
        toNode: '99aabbccddeeff00',
        toSide: 'top',
        toEnd: 'arrow',
        color: '5',
        rest: {},
      },
    ])
    expect(board.arrows).toEqual([])
    expect(board.rest).toEqual({})
  })

  // Focus of the review, item 1.
  it('opens a file another app wrote, takes an edit and keeps everything it does not know', () => {
    const board = read(FOREIGN)
    expect(node(board, 'n1').color).toBe('#FFAA00')
    const text = formatBoard(moved(board, 'n1', 100))
    expect(text).toBe(
      canvas(
        [
          '{"id":"n1","type":"text","text":"Primeiro","x":100,"y":0,"width":250,"height":60,"color":"#FFAA00","styleAttributes":{"shape":"pill"}}',
          '{"id":"n2","type":"text","text":"Segundo","x":300,"y":0,"width":250,"height":60,"zIndex":3}',
        ],
        [
          '{"id":"e1","fromNode":"n1","toNode":"n2","toEnd":"arrow","label":"depois","styleAttributes":{"path":"dotted"}}',
        ],
        ['"metadata":{"version":"1.0-1.0","frontmatter":{}}'],
      ),
    )
    // Written once, the file is stable: reading and writing again changes nothing.
    expect(formatBoard(read(text))).toBe(text)
  })

  it('adds the final line break a file without one lacks, and nothing else', () => {
    const withoutBreak = OBSIDIAN.slice(0, -1)
    expect(formatBoard(read(withoutBreak))).toBe(OBSIDIAN)
  })
})

describe('colors', () => {
  it.each([
    ['1', '1'],
    ['6', '6'],
    ['#7c3aed', '#7c3aed'],
    ['#FFF', '#FFF'],
    ['#ff000080', '#ff000080'],
  ])('reads %s as a color', (written, color) => {
    const board = read(
      canvas([
        `{"id":"a","type":"text","text":"","x":0,"y":0,"width":1,"height":1,"color":"${written}"}`,
      ]),
    )
    expect(board.nodes[0]?.color).toBe(color)
  })

  it.each(['7', '0', 'red', '#12', '#gggggg', ''])(
    'does not draw %j as a color, and writes it back as it was',
    (written) => {
      const text = canvas([
        `{"id":"a","type":"text","text":"","x":0,"y":0,"width":1,"height":1,"color":"${written}"}`,
      ])
      const board = read(text)
      expect(board.nodes[0]?.color).toBeUndefined()
      expect(board.nodes[0]?.rest).toEqual({ color: written })
      expect(formatBoard(board)).toBe(text)
    },
  )

  it('writes the color the app set, not the unreadable one the file had', () => {
    const board = read(
      canvas(['{"id":"a","type":"text","text":"","x":0,"y":0,"width":1,"height":1,"color":"red"}']),
    )
    const recolored = {
      ...board,
      nodes: board.nodes.map((item) => ({ ...item, color: '3' as const })),
    }
    expect(formatBoard(recolored)).toBe(
      canvas(['{"id":"a","type":"text","text":"","x":0,"y":0,"width":1,"height":1,"color":"3"}']),
    )
  })
})

describe('byte order mark and line endings', () => {
  it('reads CRLF and a byte order mark; writes LF and keeps the mark', () => {
    const crlf = `${BOM}${OBSIDIAN.replaceAll('\n', '\r\n')}`
    const board = read(crlf)
    expect(board.bom).toBe(true)
    expect(board.nodes).toHaveLength(6)
    expect(formatBoard(board)).toBe(`${BOM}${OBSIDIAN}`)
  })

  it('writes no mark when the file had none', () => {
    expect(read(OBSIDIAN).bom).not.toBe(true)
    expect(formatBoard(read(OBSIDIAN)).charCodeAt(0)).toBe('{'.charCodeAt(0))
  })

  it('keeps a line break inside a text as the text has it', () => {
    const text = canvas([
      '{"id":"a","type":"text","text":"linha 1\\r\\nlinha 2","x":0,"y":0,"width":1,"height":1}',
    ])
    expect(read(text).nodes[0]).toMatchObject({ text: 'linha 1\r\nlinha 2' })
    expect(formatBoard(read(text))).toBe(text)
  })
})

describe('ids', () => {
  const noId = '{"type":"text","text":"sem id","x":0,"y":0,"width":10,"height":10}'

  it('gives an object without id one, the same each time the same text is read', () => {
    const text = canvas([
      noId,
      '{"id":"b","type":"text","text":"b","x":0,"y":0,"width":1,"height":1}',
    ])
    const first = read(text)
    const second = read(text)
    const id = first.nodes[0]?.id ?? ''
    expect(id).toMatch(/^[0-9a-f]{16}$/u)
    expect(second.nodes[0]?.id).toBe(id)
    expect(boardKey(first)).toBe(boardKey(second))
    // Written only when the board is saved: then the file has it.
    expect(formatBoard(first)).toContain(`{"id":"${id}","type":"text","text":"sem id"`)
  })

  it('gives two identical objects without id two different ids', () => {
    const board = read(canvas([noId, noId]))
    const [a, b] = board.nodes
    expect(a?.id).not.toBe(b?.id)
  })

  it('gives the second of two objects with the same id a new one; arrows keep the first', () => {
    const board = read(
      canvas(
        [
          '{"id":"x","type":"text","text":"primeiro","x":0,"y":0,"width":1,"height":1}',
          '{"id":"x","type":"text","text":"segundo","x":0,"y":0,"width":1,"height":1}',
          '{"id":"y","type":"text","text":"y","x":0,"y":0,"width":1,"height":1}',
        ],
        [
          '{"id":"x","fromNode":"x","toNode":"y"}',
          '{"id":"e","fromNode":"y","toNode":"x"}',
          '{"id":"e","fromNode":"x","toNode":"y"}',
        ],
      ),
    )
    const ids = [...board.nodes, ...board.edges].map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(board.nodes.map((item) => [item.id === 'x', 'text' in item ? item.text : ''])).toEqual([
      [true, 'primeiro'],
      [false, 'segundo'],
      [false, 'y'],
    ])
    expect(board.edges.map((edge) => [edge.fromNode, edge.toNode])).toEqual([
      ['x', 'y'],
      ['y', 'x'],
      ['x', 'y'],
    ])
    expect(board.edges[0]?.id).not.toBe('x')
    expect(board.edges[1]?.id).toBe('e')
    expect(board.edges[2]?.id).not.toBe('e')
  })
})

describe('what the app does not draw', () => {
  it('keeps an arrow to an object that does not exist, without drawing it', () => {
    const text = canvas(
      ['{"id":"a","type":"text","text":"a","x":0,"y":0,"width":1,"height":1}'],
      [
        '{"id":"e1","fromNode":"a","toNode":"a"}',
        '{"id":"e2","fromNode":"a","toNode":"sumiu","label":"órfã"}',
      ],
    )
    const board = read(text)
    expect(board.edges.map((edge) => edge.id)).toEqual(['e1'])
    expect(formatBoard(board)).toBe(text)
  })

  it.each([
    [
      'an object of a kind JSON Canvas 1.0 does not have',
      '{"id":"v","type":"video","x":0,"y":0,"width":1,"height":1}',
    ],
    ['an object without position', '{"id":"p","type":"text","text":"p","width":1,"height":1}'],
    ['a text object without text', '{"id":"t","type":"text","x":0,"y":0,"width":1,"height":1}'],
    [
      'an id that is not text',
      '{"id":7,"type":"text","text":"t","x":0,"y":0,"width":1,"height":1}',
    ],
    [
      'a size that is not a number',
      '{"id":"s","type":"text","text":"t","x":0,"y":0,"width":"1","height":1}',
    ],
    ['a value that is not an object', '42'],
  ])('keeps %s where it was written, without drawing it', (_, written) => {
    const text = canvas([
      '{"id":"a","type":"text","text":"a","x":0,"y":0,"width":1,"height":1}',
      written,
    ])
    const board = read(text)
    expect(board.nodes.map((item) => item.id)).toEqual(['a'])
    expect(formatBoard(board)).toBe(text)
  })

  it('keeps optional fields it cannot read as they were written', () => {
    const text = canvas(
      [
        '{"id":"f","type":"file","file":"a.md","x":0,"y":0,"width":1,"height":1,"subpath":"sem-cerquilha"}',
        '{"id":"g","type":"group","x":0,"y":0,"width":1,"height":1,"backgroundStyle":"stretch"}',
      ],
      ['{"id":"e","fromNode":"f","toNode":"g","fromSide":"middle","toEnd":"circle"}'],
    )
    const board = read(text)
    expect(board.nodes[0]).toMatchObject({ rest: { subpath: 'sem-cerquilha' } })
    expect(board.nodes[0]).not.toHaveProperty('subpath')
    expect(board.nodes[1]).toMatchObject({ rest: { backgroundStyle: 'stretch' } })
    expect(board.edges[0]).toMatchObject({ rest: { fromSide: 'middle', toEnd: 'circle' } })
    expect(formatBoard(board)).toBe(text)
  })

  it('keeps arrows and loose arrows it cannot read where they were written', () => {
    const text = canvas(
      ['{"id":"a","type":"text","text":"a","x":0,"y":0,"width":1,"height":1}'],
      [
        '{"id":"ok","fromNode":"a","toNode":"a"}',
        '42',
        '{"id":"sem-destino","fromNode":"a"}',
        '{"id":5,"fromNode":"a","toNode":"a"}',
      ],
      [
        '"iztu":{\n\t\t"arrows":[\n\t\t\t{"id":"solta","from":{"x":0,"y":0},"to":{"node":"a"}},\n\t\t\t"texto",\n\t\t\t{"id":7,"from":{"x":0,"y":0},"to":{"x":1,"y":1}},\n\t\t\t{"id":"sem-fim","from":{"x":0,"y":0}}\n\t\t]\n\t}',
      ],
    )
    const board = read(text)
    expect(board.edges.map((edge) => edge.id)).toEqual(['ok'])
    expect(board.arrows.map((arrow) => arrow.id)).toEqual(['solta'])
    expect(formatBoard(board)).toBe(text)
  })

  it('keeps a top-level iztu field that is not an object, while there are no loose arrows', () => {
    const text = canvas([], [], ['"iztu":5'])
    const board = read(text)
    expect(board.rest).toEqual({ iztu: 5 })
    expect(formatBoard(board)).toBe(text)
    // Loose arrows need the field to be an object: the arrows win.
    const withArrow = formatBoard({
      ...board,
      arrows: [{ id: 'f', from: { x: 0, y: 0 }, to: { x: 1, y: 1 } }],
    })
    expect(read(withArrow).arrows).toHaveLength(1)
  })
})

describe('what only the Iztu writes', () => {
  it('gives a file written by the Iztu back byte for byte', () => {
    expect(formatBoard(read(IZTU))).toBe(IZTU)
  })

  it('reads free text: a text node of kind text, which Obsidian shows as a card', () => {
    const text = `{
\t"nodes":[
\t\t{"id":"t1","type":"text","text":"# Ideias","x":0,"y":0,"width":280,"height":64,"iztu":{"kind":"text"}}
\t],
\t"edges":[]
}
`
    const board = read(text)
    expect(board.nodes[0]?.iztu).toEqual({ kind: 'text', rest: {} })
    expect(formatBoard(board)).toBe(text)
  })

  it('reads the kind of each object, the arrows and the loose arrows', () => {
    const board = read(IZTU)
    expect(board.nodes.map((item) => item.iztu)).toEqual([
      { kind: 'sticky', size: 'm', rest: {} },
      { kind: 'shape', shape: 'diamond', locked: true, rest: {} },
      { kind: 'code', language: 'python', rest: { theme: 'noite' } },
      {
        kind: 'ink',
        ink: { tool: 'pen', width: 4, points: [0, 0, 0.5, 10.5, 20.2, 0.7, 80, 40, 1] },
        rest: {},
      },
    ])
    expect(board.edges[0]?.iztu).toEqual({ route: 'elbow', dash: true, rest: {} })
    expect(board.arrows).toEqual([
      {
        id: '01JFQ8Z3K2M4N6P8R0S2T4V6WD',
        from: { node: '01JFQ8Z3K2M4N6P8R0S2T4V6W9', side: 'bottom' },
        to: { x: 380, y: 200 },
        toEnd: 'arrow',
        label: 'talvez',
        route: 'curve',
        rest: {},
      },
      {
        id: '01JFQ8Z3K2M4N6P8R0S2T4V6WE',
        from: { x: -100, y: -100 },
        to: { x: -20, y: -40 },
        fromEnd: 'none',
        toEnd: 'arrow',
        color: '#ff0000',
        dash: true,
        rest: { weight: 2 },
      },
    ])
  })

  it('keeps values of a later version it cannot read, and writes them back', () => {
    const text = canvas(
      [
        '{"id":"a","type":"text","text":"a","x":0,"y":0,"width":1,"height":1,"iztu":{"kind":"video","size":"xl","locked":"sim","ink":{"tool":"pen","width":2,"points":[1,2]}}}',
        '{"id":"b","type":"text","text":"b","x":0,"y":0,"width":1,"height":1,"iztu":"texto"}',
      ],
      [],
      [
        '"iztu":{\n\t\t"arrows":[\n\t\t\t{"id":"r","from":{"node":"sumiu"},"to":{"x":1,"y":1}},\n\t\t\t{"id":"s","from":{"x":0,"y":0,"z":1},"to":{"x":1,"y":1}}\n\t\t]\n\t}',
      ],
    )
    const board = read(text)
    expect(board.nodes[0]?.iztu).toEqual({
      rest: {
        kind: 'video',
        size: 'xl',
        locked: 'sim',
        ink: { tool: 'pen', width: 2, points: [1, 2] },
      },
    })
    expect(board.nodes[1]?.iztu).toBeUndefined()
    expect(board.nodes[1]?.rest).toEqual({ iztu: 'texto' })
    expect(board.arrows).toEqual([])
    expect(formatBoard(board)).toBe(text)
  })

  it('writes loose arrows the app adds in the top-level iztu field', () => {
    const board = read(OBSIDIAN)
    const text = formatBoard({
      ...board,
      arrows: [
        { id: 'z', from: { x: 1.4, y: 2.6 }, to: { node: '5a0c1e7f3b9d2468', side: 'left' } },
      ],
    })
    expect(
      text.endsWith(
        '\t],\n\t"iztu":{\n\t\t"arrows":[\n\t\t\t{"id":"z","from":{"x":1,"y":3},"to":{"node":"5a0c1e7f3b9d2468","side":"left"}}\n\t\t]\n\t}\n}\n',
      ),
    ).toBe(true)
    expect(read(text).arrows).toEqual([
      { id: 'z', from: { x: 1, y: 3 }, to: { node: '5a0c1e7f3b9d2468', side: 'left' }, rest: {} },
    ])
  })
})

describe('writing', () => {
  it('writes an empty board in the layout Obsidian uses', () => {
    expect(formatBoard({ nodes: [], edges: [], arrows: [], rest: {} })).toBe(
      '{\n\t"nodes":[],\n\t"edges":[]\n}\n',
    )
  })

  it('writes whole numbers for position and size', () => {
    const text = canvas([
      '{"id":"a","type":"text","text":"a","x":10.5,"y":-3.5,"width":99.6,"height":0.4}',
    ])
    expect(formatBoard(read(text))).toBe(
      canvas(['{"id":"a","type":"text","text":"a","x":11,"y":-3,"width":100,"height":0}']),
    )
  })

  it('writes known fields in their order whatever order the object has them in', () => {
    const shuffled: BoardNode = {
      rest: { extra: true },
      height: 2,
      width: 1,
      y: 0,
      x: 0,
      text: 't',
      color: '1',
      type: 'text',
      id: 'a',
      iztu: { rest: {}, size: 's', kind: 'sticky' },
    }
    expect(formatBoard({ nodes: [shuffled], edges: [], arrows: [], rest: {} })).toBe(
      canvas([
        '{"id":"a","type":"text","text":"t","x":0,"y":0,"width":1,"height":2,"color":"1","iztu":{"kind":"sticky","size":"s"},"extra":true}',
      ]),
    )
  })
})

describe('files that are not boards, and limits', () => {
  it.each([
    [BROKEN, 'not-json'],
    ['{', 'not-json'],
    ['nul', 'not-json'],
    ['[]', 'not-canvas'],
    ['5', 'not-canvas'],
    ['null', 'not-canvas'],
    ['"quadro"', 'not-canvas'],
    ['{"nodes":{}}', 'not-canvas'],
    ['{"nodes":null}', 'not-canvas'],
    ['{"nodes":[],"edges":"nenhuma"}', 'not-canvas'],
    ['{"name":"pacote","version":"1.0.0"}', 'not-canvas'],
  ] as const)('refuses %j as %s', (text, problem) => {
    expect(problemOf(text)).toBe(problem)
  })

  it.each(['', '  \n', '{}', `${BOM}{}`])('reads %j as an empty board', (text) => {
    expect(read(text)).toMatchObject({ nodes: [], edges: [], arrows: [], rest: {} })
  })

  it('refuses a text over the size limit without reading it', () => {
    expect(problemOf(' '.repeat(BOARD_LIMITS.bytes + 1))).toBe('too-large')
  })

  it('refuses more objects than the limit, counting nodes, arrows and loose arrows', () => {
    expect(BOARD_LIMITS.objects).toBe(10_000)
    expect(problemOf(bigBoardText(6_000, 4_000))).toBe('none')
    expect(problemOf(bigBoardText(6_000, 4_001))).toBe('too-many')
    const arrows = Array.from(
      { length: 2 },
      (_, at) => `{"id":"f${String(at)}","from":{"x":0,"y":0},"to":{"x":1,"y":1}}`,
    )
    expect(
      problemOf(
        bigBoardText(9_999).replace(
          /\n\}\n$/u,
          `,\n\t"iztu":{"arrows":[${arrows.join(',')}]}\n}\n`,
        ),
      ),
    ).toBe('too-many')
  })

  it('reads a large board and writes it back as it was', () => {
    const text = bigBoardText(5_000, 5_000)
    const board = read(text)
    expect(board.nodes).toHaveLength(5_000)
    expect(board.edges).toHaveLength(5_000)
    expect(formatBoard(board)).toBe(text)
  })

  it('refuses nesting deep enough to exhaust a reader, without parsing it', () => {
    const deep = `{"nodes":[],"x":${'['.repeat(100_000)}${']'.repeat(100_000)}}`
    expect(problemOf(deep)).toBe('too-large')
    // Brackets inside text do not count.
    const inText = canvas([
      `{"id":"a","type":"text","text":"${'['.repeat(500)}","x":0,"y":0,"width":1,"height":1}`,
    ])
    expect(problemOf(inText)).toBe('none')
  })
})

describe('hostile keys', () => {
  it('keeps __proto__ and constructor as plain data and never touches a prototype', () => {
    const text = canvas(
      [
        '{"id":"a","type":"text","text":"a","x":0,"y":0,"width":1,"height":1,"iztu":{"__proto__":{"polluted":"no"}},"__proto__":{"polluted":"no"},"constructor":{"prototype":{"polluted":"no"}}}',
      ],
      ['{"id":"e","fromNode":"a","toNode":"a","__proto__":{"polluted":"no"}}'],
      ['"__proto__":{"polluted":"no"}', '"constructor":{"prototype":{"polluted":"no"}}'],
    )
    const board = read(text)
    const first = board.nodes[0]
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined()
    expect(Object.getPrototypeOf(board.rest)).toBe(Object.prototype)
    expect(Object.getPrototypeOf(first?.rest)).toBe(Object.prototype)
    expect(Object.getPrototypeOf(first?.iztu?.rest)).toBe(Object.prototype)
    expect(Object.keys(first?.rest ?? {})).toEqual(['__proto__', 'constructor'])
    expect(Object.keys(board.rest)).toEqual(['__proto__', 'constructor'])
    expect(formatBoard(board)).toBe(text)
  })
})

describe('the key of a board (what is drawn)', () => {
  it('is the same for the same board written in another layout and key order', () => {
    const relaid = FOREIGN.replace(
      '{"x": 0, "y": 0, "width": 250, "height": 60, "type": "text", "text": "Primeiro", "id": "n1", "color": "#FFAA00", "styleAttributes": {"shape": "pill"}}',
      '{"id": "n1", "type": "text", "text": "Primeiro", "x": 0, "y": 0, "width": 250, "height": 60, "color": "#FFAA00", "styleAttributes": {"shape": "pill"}}',
    )
    expect(relaid).not.toBe(FOREIGN)
    expect(boardKey(read(relaid))).toBe(boardKey(read(FOREIGN)))
    expect(boardKey(read(formatBoard(read(FOREIGN))))).toBe(boardKey(read(FOREIGN)))
  })

  it('does not count what is not drawn: unknown fields and fractions of a pixel', () => {
    const board = read(IZTU)
    const quiet: Board = {
      ...board,
      rest: { other: 1 },
      nodes: board.nodes.map((item) => ({ ...item, x: item.x + 0.2, rest: { note: 'x' } })),
    }
    expect(boardKey(quiet)).toBe(boardKey(board))
  })

  it('counts every change that is drawn', () => {
    const board = read(IZTU)
    const [first, second] = board.nodes
    if (first === undefined || second === undefined) throw new Error('two nodes')
    const key = boardKey(board)
    const changes: Board[] = [
      moved(board, first.id, 1),
      { ...board, nodes: [second, first, ...board.nodes.slice(2)] },
      { ...board, nodes: board.nodes.slice(1) },
      { ...board, nodes: [{ ...first, color: '5' }, ...board.nodes.slice(1)] },
      {
        ...board,
        nodes: [
          { ...first, iztu: { kind: 'sticky', size: 'l', rest: {} } },
          ...board.nodes.slice(1),
        ],
      },
      { ...board, nodes: [{ ...first, type: 'text', text: 'outra' }, ...board.nodes.slice(1)] },
      { ...board, edges: [] },
      { ...board, arrows: board.arrows.slice(1) },
      { ...board, arrows: board.arrows.map((arrow) => ({ ...arrow, dash: false })) },
    ]
    for (const change of changes) expect(boardKey(change)).not.toBe(key)
  })
})

describe('paths', () => {
  it('recognizes board files by extension', () => {
    expect(isBoardPath('boards/Ideias.canvas')).toBe(true)
    expect(isBoardPath('boards/Ideias.CANVAS')).toBe(true)
    expect(isBoardPath('notes/Ideias.md')).toBe(false)
  })
})
