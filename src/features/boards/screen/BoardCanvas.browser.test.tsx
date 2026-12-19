import { useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import type { MarkdownNode } from '@/kernel'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { VaultFS } from '@/platform/types'
import { TooltipProvider } from '@/ui'
import { SHIFT_TAB, TAB } from '@/ui/testing/keys'
import { formatBoard, type Board, type BoardNode } from '@/vault/board-format'
import { createBoard, readCurrentBoard } from '@/vault/boards'
import { BoardBuffer } from '@/features/boards/buffer/board-buffer'
import BoardCanvas from './BoardCanvas'
import { BoardServicesContext, NO_SERVICES, type BoardServices } from './services'

// The board's canvas over a real buffer and an in-memory vault: what the person does with the
// keyboard (make, type, walk, move, link, delete, undo) reaches the board and the file in whole
// numbers; the app's shortcuts come first; and a change from another device that arrives while a
// text is typed is joined without losing a letter or the field.

let root: Root | undefined
const buffers: BoardBuffer[] = []

afterEach(() => {
  root?.unmount()
  root = undefined
  for (const buffer of buffers.splice(0)) buffer.dispose()
  document.body.replaceChildren()
})

function note(id: string, text: string, x: number, y: number): BoardNode {
  return { id, type: 'text', text, x, y, width: 200, height: 120, rest: {} }
}

function board(...nodes: BoardNode[]): Board {
  return { nodes, edges: [], arrows: [], rest: {} }
}

async function boardFile(
  fs: VaultFS,
  written: Board,
  saveDelayMs = 50,
): Promise<{ path: string; buffer: BoardBuffer }> {
  const path = await createBoard(fs, null, 'Ideias', 'blank')
  await fs.write(path, formatBoard(written))
  const current = await readCurrentBoard(fs, path)
  if (current?.kind !== 'board') throw new Error('no board')
  const buffer = new BoardBuffer(fs, current.file, { drafts: null, saveDelayMs })
  buffers.push(buffer)
  return { path, buffer }
}

/** The field where an object's text is written, once it is there. */
function editorField(): Promise<HTMLTextAreaElement> {
  return vi.waitFor(() => {
    const element = document.querySelector<HTMLTextAreaElement>('textarea.bc-editor')
    if (element === null) throw new Error('no text field yet')
    return element
  })
}

/**
 * A stand-in for the notes' reader, enough for these texts: `**bold**`, `[label](address)` and
 * plain text. Like the real one, it fails when it is handed no text.
 */
function fakeReader(source: string): MarkdownNode {
  const paragraph = (node: MarkdownNode): MarkdownNode => ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [node] }],
  })
  const link = /^\[(.+)\]\((.+)\)$/u.exec(source.trim())
  if (link !== null)
    return paragraph({
      type: 'text',
      text: link[1],
      marks: [{ type: 'link', attrs: { href: link[2] } }],
    })
  const bold = /^\*\*(.+)\*\*$/u.exec(source.trim())
  if (bold !== null) return paragraph({ type: 'text', text: bold[1], marks: [{ type: 'bold' }] })
  return paragraph({ type: 'text', text: source.replace(/\n/gu, ' ') })
}

function inObject(id: string, selector: string): Element | null {
  return document.querySelector(`.react-flow__node[data-id="${id}"] ${selector}`)
}

function Canvas({
  buffer,
  focusObject,
}: {
  buffer: BoardBuffer
  focusObject?: { id: string; seq: number }
}) {
  const shown = useSyncExternalStore(buffer.subscribe, buffer.getBoard)
  return (
    <BoardCanvas
      board={shown}
      change={(next) => {
        buffer.change(next)
      }}
      latest={buffer.getBoard}
      readOnly={false}
      label="Quadro Ideias"
      focusObject={focusObject}
    />
  )
}

function mount(
  node: ReactNode,
  services: Partial<BoardServices> = {},
): {
  escaped: () => number
} {
  let escapes = 0
  if (root === undefined) {
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  flushSync(() => {
    root?.render(
      <TooltipProvider>
        <BoardServicesContext value={{ ...NO_SERVICES, ...services }}>
          <div
            style={{ width: '900px', height: '640px', display: 'flex' }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') escapes++
            }}
          >
            {node}
          </div>
        </BoardServicesContext>
      </TooltipProvider>,
    )
  })
  return { escaped: () => escapes }
}

function surface(): HTMLElement {
  const element = document.querySelector<HTMLElement>('.bc-flow')
  if (element === null) throw new Error('no canvas')
  return element
}

async function drawn(): Promise<HTMLElement> {
  await vi.waitFor(() => {
    expect(document.querySelector('.react-flow__viewport')).not.toBeNull()
  })
  return surface()
}

function objectNamed(name: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('.react-flow__node[role="group"]')].find(
    (element) => element.getAttribute('aria-label') === name,
  )
  if (found === undefined) throw new Error(`no object ${name}`)
  return found
}

function said(): string {
  return document.querySelector('[aria-live="polite"]')?.textContent.trim() ?? ''
}

async function fileOn(fs: VaultFS, path: string): Promise<Board> {
  const current = await readCurrentBoard(fs, path)
  if (current?.kind !== 'board') throw new Error('no board')
  return current.file.board
}

describe('the board canvas', () => {
  it('makes a sticky note with N, takes what is typed, and undoes the typing, then the note', async () => {
    const fs = createMemoryVaultFS()
    const { buffer, path } = await boardFile(fs, board())
    mount(<Canvas buffer={buffer} />)
    ;(await drawn()).focus()

    await userEvent.keyboard('n')
    const field = await editorField()
    expect(document.activeElement).toBe(field)
    await userEvent.keyboard('Filas e pilhas')
    await userEvent.keyboard('{Escape}')

    expect(document.querySelector('textarea.bc-editor')).toBeNull()
    const [made] = buffer.getBoard().nodes
    expect(made).toMatchObject({
      type: 'text',
      text: 'Filas e pilhas',
      color: '3',
      iztu: { kind: 'sticky', size: 'm' },
    })
    for (const value of [made?.x, made?.y, made?.width, made?.height]) {
      expect(Number.isInteger(value)).toBe(true)
    }
    // Escape gave the keyboard back to the note.
    expect(document.activeElement).toBe(objectNamed('Filas e pilhas'))
    await vi.waitFor(async () => {
      expect(
        (await fileOn(fs, path)).nodes.map((node) => node.type === 'text' && node.text),
      ).toEqual(['Filas e pilhas'])
    })

    // The letters typed are one step; making the note is another.
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(buffer.getBoard().nodes.map((node) => node.type === 'text' && node.text)).toEqual([''])
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(buffer.getBoard().nodes).toEqual([])
    await userEvent.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
    expect(buffer.getBoard().nodes).toHaveLength(1)
  })

  it('keeps typing through a change from another device, which is joined with what was typed', async () => {
    const fs = createMemoryVaultFS()
    const first = board(note('a', 'Pilha', 0, 0), note('b', 'Fila', 400, 0))
    // Nothing is saved on its own here: the other device's file is joined with what is unsaved.
    const { buffer, path } = await boardFile(fs, first, 60_000)
    mount(<Canvas buffer={buffer} />)
    await drawn()

    surface().focus()
    await userEvent.keyboard(TAB)
    expect(document.activeElement).toBe(objectNamed('Pilha'))
    await userEvent.keyboard('{Enter}')
    const field = await editorField()
    await userEvent.keyboard(' de chamadas e')

    // Another device moves the other note, and its file arrives while the field is open.
    const theirs = board(note('a', 'Pilha', 0, 0), note('b', 'Fila', 900, 40))
    await fs.write(path, formatBoard(theirs))
    await buffer.checkDisk()
    await vi.waitFor(() => {
      expect(buffer.getBoard().nodes.map((node) => [node.id, node.x])).toEqual([
        ['a', 0],
        ['b', 900],
      ])
    })

    // The same field, still in focus, with every letter; typing goes on.
    expect(document.querySelector('textarea.bc-editor')).toBe(field)
    expect(document.activeElement).toBe(field)
    expect(field.value).toBe('Pilha de chamadas e')
    await userEvent.keyboard(' filas')
    expect(field.value).toBe('Pilha de chamadas e filas')
    await userEvent.keyboard('{Escape}')
    expect(await buffer.flush()).toBe(true)
    await vi.waitFor(async () => {
      const saved = await fileOn(fs, path)
      expect(
        saved.nodes.map((node) => [node.id, node.type === 'text' && node.text, node.x]),
      ).toEqual([
        ['a', 'Pilha de chamadas e filas', 0],
        ['b', 'Fila', 900],
      ])
    })

    // Undo takes back what was typed here, never the other device's move.
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(
      buffer.getBoard().nodes.map((node) => [node.type === 'text' && node.text, node.x]),
    ).toEqual([
      ['Pilha', 0],
      ['Fila', 900],
    ])
  })

  it('walks the objects in reading order, says each with its arrows, and moves one in whole steps', async () => {
    const fs = createMemoryVaultFS()
    const first: Board = {
      ...board(note('b', 'Fila', 400, 10), note('a', 'Pilha', 0, 0), note('c', 'Deque', 0, 300)),
      edges: [{ id: 'e', fromNode: 'a', toNode: 'b', rest: {} }],
    }
    const { buffer } = await boardFile(fs, first)
    mount(<Canvas buffer={buffer} />)
    surface().focus()

    await userEvent.keyboard(TAB)
    expect(document.activeElement).toBe(objectNamed('Pilha'))
    await vi.waitFor(() => {
      expect(said()).toBe('Cartão “Pilha”. Ligado a “Fila”.')
    })
    await userEvent.keyboard(TAB)
    expect(document.activeElement).toBe(objectNamed('Fila'))
    await userEvent.keyboard(TAB)
    expect(document.activeElement).toBe(objectNamed('Deque'))
    await vi.waitFor(() => {
      expect(said()).toBe('Cartão “Deque”. Sem setas.')
    })

    await userEvent.keyboard('{ArrowRight}{ArrowRight}{Shift>}{ArrowDown}{/Shift}')
    expect(buffer.getBoard().nodes.find((node) => node.id === 'c')).toMatchObject({ x: 16, y: 340 })
    // Moving by keys in a row is one step.
    await userEvent.keyboard('{Control>}z{/Control}')
    expect(buffer.getBoard().nodes.find((node) => node.id === 'c')).toMatchObject({ x: 0, y: 300 })
  })

  it('links two objects with an arrow from the keyboard: L, Tab to the other, Enter', async () => {
    const fs = createMemoryVaultFS()
    const { buffer } = await boardFile(
      fs,
      board(note('a', 'Pilha', 0, 0), note('b', 'Fila', 400, 0)),
    )
    mount(<Canvas buffer={buffer} />)
    surface().focus()

    await userEvent.keyboard(TAB)
    await userEvent.keyboard('l')
    await vi.waitFor(() => {
      expect(said()).toMatch(/^Ligar “Pilha”/)
    })
    await userEvent.keyboard(TAB)
    expect(document.activeElement).toBe(objectNamed('Fila'))
    await userEvent.keyboard('{Enter}')

    expect(buffer.getBoard().edges).toEqual([
      expect.objectContaining({ fromNode: 'a', fromSide: 'right', toNode: 'b', toSide: 'left' }),
    ])
    await vi.waitFor(() => {
      expect(document.querySelectorAll('.react-flow__edge')).toHaveLength(1)
    })
    expect(said()).toBe('Seta criada de “Pilha” para “Fila”.')
    // The new arrow has the keyboard, and Shift+Tab goes back through the objects from it.
    await vi.waitFor(() => {
      expect(document.activeElement?.closest('.react-flow__edge')).not.toBeNull()
    })
    await userEvent.keyboard(SHIFT_TAB)
    expect(document.activeElement).toBe(objectNamed('Fila'))
  })

  it('deletes what is selected but not a locked object, and Escape steps out in turn', async () => {
    const fs = createMemoryVaultFS()
    const locked: BoardNode = { ...note('b', 'Fila', 400, 0), iztu: { locked: true, rest: {} } }
    const { buffer } = await boardFile(fs, board(note('a', 'Pilha', 0, 0), locked))
    const { escaped } = mount(<Canvas buffer={buffer} />)
    surface().focus()

    await userEvent.keyboard(TAB)
    await userEvent.keyboard(TAB)
    await userEvent.keyboard('{Delete}')
    expect(buffer.getBoard().nodes.map((node) => node.id)).toEqual(['a', 'b'])
    await vi.waitFor(() => {
      expect(said()).toBe('Este objeto está travado: destrave para mudá-lo.')
    })

    // Escape first lets go of the selection; with nothing selected it leaves the canvas.
    await userEvent.keyboard('{Escape}')
    expect(escaped()).toBe(0)
    await userEvent.keyboard('{Escape}')
    expect(escaped()).toBe(1)

    objectNamed('Pilha').focus()
    await userEvent.keyboard(TAB)
    await userEvent.keyboard(SHIFT_TAB)
    expect(document.activeElement).toBe(objectNamed('Pilha'))
    await userEvent.keyboard('{Delete}')
    expect(buffer.getBoard().nodes.map((node) => node.id)).toEqual(['b'])
  })

  it('leaves a key to the app when it is one of the app’s shortcuts', async () => {
    const fs = createMemoryVaultFS()
    const { buffer } = await boardFile(fs, board())
    const ran: string[] = []
    mount(<Canvas buffer={buffer} />, {
      shortcut: (event) => {
        if (event.key !== 'n') return false
        ran.push(event.key)
        return true
      },
    })
    ;(await drawn()).focus()
    await userEvent.keyboard('n')
    expect(ran).toEqual(['n'])
    expect(buffer.getBoard().nodes).toEqual([])
    await userEvent.keyboard('t')
    expect(buffer.getBoard().nodes).toMatchObject([{ iztu: { kind: 'text' } }])
  })

  it('copies and pastes objects, the copy beside the original, with new ids', async () => {
    const fs = createMemoryVaultFS()
    const { buffer } = await boardFile(fs, board(note('a', 'Pilha', 0, 0)))
    mount(<Canvas buffer={buffer} />)
    surface().focus()
    await userEvent.keyboard(TAB)
    await userEvent.keyboard('{Control>}d{/Control}')
    const [original, copy] = buffer.getBoard().nodes
    expect(copy).toMatchObject({ text: 'Pilha', x: 24, y: 24 })
    expect(copy?.id).not.toBe(original?.id)
    await vi.waitFor(() => {
      expect(said()).toBe('1 objeto duplicado.')
    })
  })

  it('draws light Markdown with the notes’ reader, also in an object made after it loaded', async () => {
    const fs = createMemoryVaultFS()
    const { buffer } = await boardFile(
      fs,
      board(
        note('a', '**Pilha**', 0, 0),
        note('b', '[Fila](https://example.com/fila)', 300, 0),
        note('c', '[Truque](javascript:alert(1))', 600, 0),
      ),
    )
    mount(<Canvas buffer={buffer} />, { markdown: () => Promise.resolve(fakeReader) })
    ;(await drawn()).focus()

    await vi.waitFor(() => {
      expect(inObject('a', 'strong')?.textContent).toBe('Pilha')
    })
    // A web address opens in a new tab with nothing of the app handed over; anything else is text.
    const web = inObject('b', 'a')
    expect(web?.getAttribute('href')).toBe('https://example.com/fila')
    expect(web?.getAttribute('target')).toBe('_blank')
    expect(web?.getAttribute('rel')).toBe('noopener noreferrer')
    expect(inObject('c', 'a')).toBeNull()
    expect(inObject('c', '.bc-object')?.textContent).toContain('Truque')

    // An object made once the reader is there is drawn by it too.
    await userEvent.keyboard('n')
    const field = await editorField()
    expect(document.activeElement).toBe(field)
    await userEvent.keyboard('**Fila nova**')
    await userEvent.keyboard('{Escape}')
    const made = buffer.getBoard().nodes.at(-1)
    expect(made).toMatchObject({ type: 'text', text: '**Fila nova**' })
    await vi.waitFor(() => {
      expect(inObject(made?.id ?? '', 'strong')?.textContent).toBe('Fila nova')
    })
  })

  it('brings an object asked for into view, chosen and with the keyboard, once per request', async () => {
    const fs = createMemoryVaultFS()
    const { buffer } = await boardFile(
      fs,
      board(note('a', 'Pilha', 0, 0), note('b', 'Fila', 6000, 4000)),
    )
    mount(<Canvas buffer={buffer} focusObject={{ id: 'b', seq: 1 }} />)
    await drawn()

    const inView = (name: string) => {
      const box = objectNamed(name).getBoundingClientRect()
      const view = surface().getBoundingClientRect()
      return (
        box.left >= view.left &&
        box.right <= view.right &&
        box.top >= view.top &&
        box.bottom <= view.bottom
      )
    }
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(objectNamed('Fila'))
    })
    expect(inView('Fila')).toBe(true)
    // At full size, not fitted to the whole board.
    expect(Math.round(objectNamed('Fila').getBoundingClientRect().width)).toBe(200)
    expect(said()).toMatch(/^Cartão “Fila”/)

    // The same request again changes nothing; a new one shows the other object.
    surface().focus()
    mount(<Canvas buffer={buffer} focusObject={{ id: 'b', seq: 1 }} />)
    await new Promise((done) => setTimeout(done, 300))
    expect(document.activeElement).toBe(surface())
    mount(<Canvas buffer={buffer} focusObject={{ id: 'a', seq: 2 }} />)
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(objectNamed('Pilha'))
      expect(inView('Pilha')).toBe(true)
    })
  })

  it('seen from far away, draws the sticky notes as blocks of colour without their text', async () => {
    const fs = createMemoryVaultFS()
    const sticky: BoardNode = {
      ...note('a', 'Pilha', 0, 0),
      width: 220,
      height: 220,
      color: '4',
      iztu: { kind: 'sticky', size: 'm', rest: {} },
    }
    const { buffer } = await boardFile(fs, board(sticky, note('b', 'Fila', 400, 0)))
    mount(<Canvas buffer={buffer} />)
    await drawn()
    const region = () => document.querySelector('.bc')
    const box = () => objectNamed('Pilha').querySelector('.bc-object')
    const words = () => box()?.querySelector('.bc-text, .bc-fit') ?? null
    /** How an element is shown now ('' while it is not there). */
    const visibility = (element: Element | null | undefined) =>
      element == null ? '' : getComputedStyle(element).visibility
    await vi.waitFor(() => {
      expect(words()).not.toBeNull()
    })
    expect(region()?.hasAttribute('data-far')).toBe(false)
    expect(visibility(words())).toBe('visible')

    const zoomOut = document.querySelector<HTMLButtonElement>('button[aria-label="Afastar"]')
    for (let press = 0; press < 12 && region()?.hasAttribute('data-far') !== true; press++) {
      zoomOut?.click()
      await new Promise((done) => setTimeout(done, 260))
    }
    expect(region()?.hasAttribute('data-far')).toBe(true)
    expect(visibility(words())).toBe('hidden')
    expect(visibility(box())).toBe('visible')
    const tint = box()
    expect(tint === null ? '' : getComputedStyle(tint).backgroundColor).not.toMatch(
      /^(rgba\(0, 0, 0, 0\))?$/,
    )
  })
})
