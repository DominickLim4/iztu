import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Editor } from '@tiptap/core'
import '@/features/notes/notes.css'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import type { FencedBlockProps } from './context'
import { mountEditor, testContext, unmountEditor } from './testing/mount-editor'

// A card inserted from the "/" menu arrives with its first placeholder selected, so the block
// shows its code from the first frame and keeps showing it while the person types over the
// placeholders. A moment that shows the drawn card instead makes the text below jump, and back.

const FILE = ['Antes do cartão.', '', 'Depois do cartão.', ''].join('\n')

/** A stand-in for the drawn card: taller than the card's code, as the real one is. */
function DrawnCard(props: FencedBlockProps) {
  return (
    <div data-testid="drawn-card" style={{ height: '155px' }}>
      {props.language}
    </div>
  )
}

afterEach(() => {
  unmountEditor()
})

/**
 * The top of `element()`, read at every frame and after every change to the DOM under `root`
 * (a change left in place when a task ends can be painted, frame or not), until `stop`.
 */
function watchTop(element: () => Element, root: Element): { stop: () => number[] } {
  const tops: number[] = []
  let running = true
  const read = () => {
    // A block's view placed by the editor and not yet drawn by React: both happen in one task.
    const undrawn = [...root.querySelectorAll('.node-codeBlock')].some(
      (view) => view.querySelector('.note-code') === null,
    )
    if (!undrawn) tops.push(Math.round(element().getBoundingClientRect().top))
  }
  const frame = () => {
    if (!running) return
    read()
    requestAnimationFrame(frame)
  }
  const changes = new MutationObserver(read)
  changes.observe(root, { subtree: true, childList: true, attributes: true, characterData: true })
  read()
  requestAnimationFrame(frame)
  return {
    stop: () => {
      running = false
      changes.disconnect()
      return tops
    },
  }
}

function frames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left === 0) resolve()
      else
        requestAnimationFrame(() => {
          step(left - 1)
        })
    }
    step(count)
  })
}

/** The values in the order they appear, each run of equal values once. */
function steps(tops: number[]): number[] {
  return tops.filter((top, index) => index === 0 || top !== tops[index - 1])
}

/** Where `text` starts inside the first code block, as a document position. */
function inCard(editor: Editor, text: string): number {
  let at = -1
  editor.state.doc.descendants((node, pos) => {
    if (at !== -1) return false
    if (node.type.name !== 'codeBlock') return true
    const offset = node.textContent.indexOf(text)
    if (offset !== -1) at = pos + 1 + offset
    return false
  })
  if (at === -1) throw new Error(`no "${text}" in a card`)
  return at
}

/** "/cartao" on a new line under the first paragraph, then Enter: the card from the menu. */
async function insertCard() {
  const { editor } = await mountEditor(
    createMemoryVaultFS(),
    FILE,
    testContext({ blocks: { card: DrawnCard } }),
  )
  const below = () => {
    const found = [...editor.view.dom.querySelectorAll('p')].find(
      (paragraph) => paragraph.textContent === 'Depois do cartão.',
    )
    if (found === undefined) throw new Error('no paragraph below')
    return found
  }
  editor.view.focus()
  editor.commands.setTextSelection(1 + 'Antes do cartão.'.length)
  await userEvent.keyboard('{Enter}/cartao')
  await vi.waitFor(() => {
    const option = document.querySelector('.note-suggest-option')
    if (option?.textContent.includes('Cartão') !== true) throw new Error('no card option')
  })
  await frames(3)

  const inserting = watchTop(below, editor.view.dom)
  await userEvent.keyboard('{Enter}')
  await vi.waitFor(() => {
    expect(editor.state.selection.empty).toBe(false)
  })
  await frames(10)
  const block = editor.view.dom.querySelector('.note-code[data-language="card"]')
  if (block === null) throw new Error('no card block')
  return { editor, below, block, inserted: inserting.stop() }
}

describe('a card inserted from the slash menu', () => {
  it('shows its code from the start: the text below moves once', async () => {
    const { editor, block, inserted } = await insertCard()
    expect(block.hasAttribute('data-rendered')).toBe(false)
    expect(document.querySelector('[data-testid="drawn-card"]')).toBeNull()
    const { from, to } = editor.state.selection
    expect(editor.state.doc.textBetween(from, to)).toBe('Pergunta')
    const [before] = inserted
    const after = inserted.at(-1)
    expect(after).not.toBe(before)
    expect(steps(inserted)).toEqual([before, after])
  })

  it('keeps showing its code while the placeholders are typed over: the text below stays', async () => {
    const { editor, below, block, inserted } = await insertCard()
    const settled = inserted.at(-1)

    // The front, selected on arrival.
    const front = watchTop(below, editor.view.dom)
    await userEvent.keyboard('Dois mais dois')
    await frames(10)
    expect(steps(front.stop())).toEqual([settled])

    // The back, the block's last line: the caret ends at the very end of the block.
    const back = inCard(editor, 'Resposta')
    editor.commands.setTextSelection({ from: back, to: back + 'Resposta'.length })
    await frames(3)
    const typing = watchTop(below, editor.view.dom)
    await userEvent.keyboard('Quatro sempre')
    await frames(10)
    expect(steps(typing.stop())).toEqual([settled])

    expect(block.hasAttribute('data-rendered')).toBe(false)
    expect(editor.state.doc.textContent).toContain('front: Dois mais dois\nback: Quatro sempre')
  })

  it('draws the card once the caret really leaves it: moved out, or the editor left', async () => {
    const { editor, below, block, inserted } = await insertCard()
    const code = inserted.at(-1)

    // The caret moved to the paragraph below: the drawing, and the text below moves once.
    const leaving = watchTop(below, editor.view.dom)
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    await vi.waitFor(() => {
      expect(block.hasAttribute('data-rendered')).toBe(true)
    })
    await frames(5)
    const left = leaving.stop()
    const drawn = left.at(-1)
    expect(drawn).not.toBe(code)
    expect(steps(left)).toEqual([code, drawn])
    expect(document.querySelector('[data-testid="drawn-card"]')).not.toBeNull()

    // Back in the block, the code; the editor left with the caret still there, the drawing.
    editor.commands.setTextSelection(inCard(editor, 'Resposta'))
    await vi.waitFor(() => {
      expect(block.hasAttribute('data-rendered')).toBe(false)
    })
    editor.view.dom.blur()
    await vi.waitFor(() => {
      expect(block.hasAttribute('data-rendered')).toBe(true)
    })
  })
})
