import { describe, expect, it } from 'vitest'
import type { Board, BoardEdge, BoardNode, FreeArrow } from '@/vault/board-format'
import { objectName, outlineBoard, plainText, readingOrder } from './list-model'

// The board as a list, for a screen reader and the keyboard: the objects grouped by the frame that
// holds them, in reading order, each with what it is, what it says and where its arrows go.

function text(id: string, x: number, y: number, body: string, more: Partial<BoardNode> = {}) {
  return {
    id,
    type: 'text',
    text: body,
    x,
    y,
    width: 200,
    height: 100,
    rest: {},
    ...more,
  } as BoardNode
}

function frame(id: string, x: number, y: number, width: number, height: number, label?: string) {
  return {
    id,
    type: 'group',
    x,
    y,
    width,
    height,
    ...(label === undefined ? {} : { label }),
    rest: {},
  } as BoardNode
}

function edge(id: string, fromNode: string, toNode: string, more: Partial<BoardEdge> = {}) {
  return { id, fromNode, toNode, rest: {}, ...more }
}

function board(nodes: BoardNode[], edges: BoardEdge[] = [], arrows: FreeArrow[] = []): Board {
  return { nodes, edges, arrows, rest: {} }
}

const ids = (items: readonly { id: string | null }[]) => items.map((item) => item.id)

describe('readingOrder', () => {
  it('reads from the top down and, on one row, from left to right', () => {
    const boxes = [
      { id: 'below', x: 0, y: 300, width: 100, height: 100 },
      { id: 'right', x: 400, y: 10, width: 100, height: 100 },
      { id: 'left', x: 0, y: 0, width: 100, height: 100 },
      { id: 'middle', x: 200, y: 30, width: 100, height: 100 },
    ]
    expect(ids(readingOrder(boxes))).toEqual(['left', 'middle', 'right', 'below'])
  })

  it('starts a new row once an object begins below the middle of the row’s first', () => {
    const boxes = [
      { id: 'a', x: 300, y: 0, width: 100, height: 100 },
      // Begins at 60, past the middle of a (50): a row of its own, though it overlaps a.
      { id: 'b', x: 0, y: 60, width: 100, height: 100 },
    ]
    expect(ids(readingOrder(boxes))).toEqual(['a', 'b'])
  })

  it('keeps the board’s order for objects in the same place', () => {
    const boxes = [
      { id: 'first', x: 0, y: 0, width: 10, height: 10 },
      { id: 'second', x: 0, y: 0, width: 10, height: 10 },
    ]
    expect(ids(readingOrder(boxes))).toEqual(['first', 'second'])
  })
})

describe('outlineBoard', () => {
  it('groups the objects by the frame that holds them whole, frames in reading order', () => {
    const outline = outlineBoard(
      board([
        frame('f-below', 0, 600, 800, 400, 'Depois'),
        frame('f-top', 0, 0, 800, 400, 'Ideias'),
        text('in-top', 20, 40, 'Busca'),
        text('in-below', 20, 640, 'Fila'),
        // Half in, half out of "Ideias": held by no frame.
        text('across', 700, 300, 'Pilha'),
        text('outside', 1000, 0, 'Solta'),
      ]),
    )
    expect(outline.sections.map((section) => [section.id, section.label])).toEqual([
      ['f-top', 'Ideias'],
      ['f-below', 'Depois'],
      [null, ''],
    ])
    expect(outline.sections.map((section) => ids(section.objects))).toEqual([
      ['in-top'],
      ['in-below'],
      ['outside', 'across'],
    ])
    expect(outline).toMatchObject({ objects: 4, frames: 2, arrows: 0 })
  })

  it('puts an object in the smallest frame around it when frames nest', () => {
    const outline = outlineBoard(
      board([
        frame('outer', 0, 0, 1000, 1000, 'Tudo'),
        frame('inner', 100, 100, 400, 400, 'Parte'),
        text('deep', 150, 150, 'Dentro das duas'),
        text('shallow', 600, 600, 'Só na de fora'),
      ]),
    )
    expect(outline.sections.map((section) => [section.id, ids(section.objects)])).toEqual([
      ['outer', ['shallow']],
      ['inner', ['deep']],
    ])
  })

  it('has one section with no frame when the board has no frames, and none when it is empty', () => {
    const one = outlineBoard(board([text('a', 0, 0, 'A')]))
    expect(one.sections.map((section) => section.id)).toEqual([null])
    expect(outlineBoard(board([])).sections).toEqual([])
  })

  it('keeps an empty frame as a section with no objects', () => {
    const outline = outlineBoard(board([frame('f', 0, 0, 100, 100)]))
    expect(outline.sections).toEqual([
      expect.objectContaining({ id: 'f', label: '', objects: [], links: [] }),
    ])
  })

  it('says what each object is, with its colour, shape and language', () => {
    const nodes: BoardNode[] = [
      text('sticky', 0, 0, 'Ideia', { color: '3', iztu: { kind: 'sticky', rest: {} } }),
      text('card', 300, 0, 'Um cartão do Obsidian'),
      text('shape', 600, 0, 'Decidir', {
        iztu: { kind: 'shape', shape: 'diamond', rest: {} },
        color: '#ff8800',
      }),
      text('code', 900, 0, '```python\nprint(1)\nprint(2)\n```', {
        iztu: { kind: 'code', language: 'python', rest: {} },
      }),
      text('ink', 1200, 0, '(desenho à mão)', { iztu: { kind: 'ink', rest: {} } }),
      {
        id: 'note',
        type: 'file',
        file: 'notes/Grafos.md',
        subpath: '#Busca',
        x: 0,
        y: 300,
        width: 200,
        height: 100,
        rest: {},
      },
      {
        id: 'image',
        type: 'file',
        file: 'attachments/fila.PNG',
        x: 300,
        y: 300,
        width: 200,
        height: 100,
        rest: {},
      },
      {
        id: 'drawing',
        type: 'file',
        file: 'drawings/Árvore.excalidraw',
        x: 600,
        y: 300,
        width: 200,
        height: 100,
        rest: {},
      },
      {
        id: 'other-board',
        type: 'file',
        file: 'boards/Plano.canvas',
        x: 900,
        y: 300,
        width: 200,
        height: 100,
        rest: {},
      },
      {
        id: 'pdf',
        type: 'file',
        file: 'docs/artigo.pdf',
        x: 1200,
        y: 300,
        width: 200,
        height: 100,
        rest: {},
      },
      {
        id: 'link',
        type: 'link',
        url: 'https://example.com/grafos',
        x: 0,
        y: 600,
        width: 200,
        height: 100,
        rest: {},
      },
    ]
    const [section] = outlineBoard(board(nodes)).sections
    expect(
      section?.objects.map(({ id, kind, text: said, color, shape, language, subpath }) => ({
        id,
        kind,
        said,
        color,
        shape,
        language,
        subpath,
      })),
    ).toEqual([
      {
        id: 'sticky',
        kind: 'sticky',
        said: 'Ideia',
        color: '3',
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'card',
        kind: 'text',
        said: 'Um cartão do Obsidian',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'shape',
        kind: 'shape',
        said: 'Decidir',
        color: '#ff8800',
        shape: 'diamond',
        language: null,
        subpath: null,
      },
      {
        id: 'code',
        kind: 'code',
        said: 'print(1)\nprint(2)',
        color: null,
        shape: null,
        language: 'python',
        subpath: null,
      },
      { id: 'ink', kind: 'ink', said: '', color: null, shape: null, language: null, subpath: null },
      {
        id: 'note',
        kind: 'note',
        said: 'Grafos',
        color: null,
        shape: null,
        language: null,
        subpath: '#Busca',
      },
      {
        id: 'image',
        kind: 'image',
        said: 'fila.PNG',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'drawing',
        kind: 'drawing',
        said: 'Árvore.excalidraw',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'other-board',
        kind: 'board',
        said: 'Plano.canvas',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'pdf',
        kind: 'file',
        said: 'artigo.pdf',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
      {
        id: 'link',
        kind: 'link',
        said: 'https://example.com/grafos',
        color: null,
        shape: null,
        language: null,
        subpath: null,
      },
    ])
  })

  it('takes a code block’s language from its fence when the object does not name one', () => {
    const [section] = outlineBoard(
      board([text('code', 0, 0, '```ts\nconst a = 1\n```', { iztu: { kind: 'code', rest: {} } })]),
    ).sections
    expect(section?.objects[0]).toMatchObject({ language: 'ts', text: 'const a = 1' })
  })

  it('lists where each arrow goes, seen from each end, with its label', () => {
    const outline = outlineBoard(
      board(
        [text('bfs', 0, 0, 'Busca em largura\n\nVisita por níveis.'), text('fila', 400, 0, 'Fila')],
        [edge('e1', 'bfs', 'fila', { label: 'usa' })],
      ),
    )
    const [bfs, fila] = outline.sections[0]?.objects ?? []
    expect(bfs?.name).toBe('Busca em largura')
    expect(bfs?.text).toBe('Busca em largura\n\nVisita por níveis.')
    expect(bfs?.links).toEqual([{ way: 'to', other: 'Fila', otherId: 'fila', label: 'usa' }])
    expect(fila?.links).toEqual([
      { way: 'from', other: 'Busca em largura', otherId: 'bfs', label: 'usa' },
    ])
    expect(outline.arrows).toBe(1)
  })

  it('reads the ends of an arrow as JSON Canvas does: a head at the end unless it says none', () => {
    const outline = outlineBoard(
      board(
        [
          text('a', 0, 0, 'A'),
          text('b', 300, 0, 'B'),
          text('c', 600, 0, 'C'),
          text('d', 900, 0, 'D'),
        ],
        [
          edge('both', 'a', 'b', { fromEnd: 'arrow' }),
          edge('line', 'a', 'c', { toEnd: 'none' }),
          edge('back', 'a', 'd', { fromEnd: 'arrow', toEnd: 'none', label: '  ' }),
        ],
      ),
    )
    const a = outline.sections[0]?.objects[0]
    expect(a?.links.map(({ way, other, label }) => [way, other, label])).toEqual([
      ['both', 'B', null],
      ['line', 'C', null],
      ['from', 'D', null],
    ])
  })

  it('puts the arrows that leave an object first, then both ways, lines, and those that come in', () => {
    const outline = outlineBoard(
      board(
        [text('hub', 0, 0, 'Centro'), text('x', 300, 0, 'X'), text('y', 600, 0, 'Y')],
        [
          edge('in', 'x', 'hub'),
          edge('line', 'hub', 'y', { toEnd: 'none' }),
          edge('out', 'hub', 'y'),
        ],
      ),
    )
    const hub = outline.sections[0]?.objects[0]
    expect(hub?.links.map((link) => link.way)).toEqual(['to', 'line', 'from'])
  })

  it('lists loose arrows: an end at an empty point has no object', () => {
    const arrows: FreeArrow[] = [
      { id: 'loose', from: { node: 'a' }, to: { x: 500, y: 500 } },
      { id: 'into', from: { x: -100, y: 0 }, to: { node: 'a' }, label: 'começo' },
      { id: 'nowhere', from: { x: 0, y: 0 }, to: { x: 10, y: 10 } },
    ]
    const outline = outlineBoard(board([text('a', 0, 0, 'A')], [], arrows))
    expect(outline.sections[0]?.objects[0]?.links).toEqual([
      { way: 'to', other: null, otherId: null, label: null },
      { way: 'from', other: null, otherId: null, label: 'começo' },
    ])
    expect(outline.arrows).toBe(3)
  })

  it('gives a frame’s own arrows to its section', () => {
    const outline = outlineBoard(
      board(
        [frame('f', 0, 0, 400, 400, 'Grupo'), text('a', 600, 0, 'Fora')],
        [edge('e', 'a', 'f')],
      ),
    )
    expect(outline.sections[0]?.links).toEqual([
      { way: 'from', other: 'Fora', otherId: 'a', label: null },
    ])
  })
})

describe('objectName', () => {
  it('names an object by its first line, shortened, or by what it is when it says nothing', () => {
    expect(objectName(text('a', 0, 0, '\n  **Busca** em largura\nmais'))).toBe('Busca em largura')
    expect(objectName(text('a', 0, 0, 'x'.repeat(100)))).toBe(`${'x'.repeat(59)}…`)
    expect(objectName(text('a', 0, 0, '  '))).toBe('Texto vazio')
    expect(objectName(text('a', 0, 0, '', { iztu: { kind: 'sticky', rest: {} } }))).toBe(
      'Post-it vazio',
    )
    expect(
      objectName(text('a', 0, 0, '(desenho à mão)', { iztu: { kind: 'ink', rest: {} } })),
    ).toBe('Desenho à mão')
    expect(
      objectName(text('a', 0, 0, '```js\nfoo()\n```', { iztu: { kind: 'code', rest: {} } })),
    ).toBe('foo()')
    expect(objectName(frame('f', 0, 0, 1, 1))).toBe('Moldura sem nome')
    expect(objectName(frame('f', 0, 0, 1, 1, ' Ideias '))).toBe('Ideias')
  })
})

describe('plainText', () => {
  it('takes the marks of light Markdown out and keeps the words and the lines', () => {
    expect(plainText('# Título\n**negrito**, *itálico*, __forte__ e ~~riscado~~')).toBe(
      'Título\nnegrito, itálico, forte e riscado',
    )
    expect(plainText('Veja [[notes/Grafos.md|grafos]] e [[Fila]] e [o site](https://x.y)')).toBe(
      'Veja grafos e Fila e o site',
    )
    expect(plainText('- um\n* dois\n1. três\n`código`')).toBe('• um\n• dois\n1. três\ncódigo')
  })

  it('leaves alone what only looks like a mark', () => {
    expect(plainText('snake_case_name e 2 * 3 * 4')).toBe('snake_case_name e 2 * 3 * 4')
  })

  it('trims the blank lines around the text and squeezes runs of them', () => {
    expect(plainText('\n\nA\n\n\n\nB\n\n')).toBe('A\n\nB')
  })
})
