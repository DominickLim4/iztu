import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Editor } from '@tiptap/core'
import '@/ui/tokens.css'
import '@/ui/fonts.css'
import '@/ui/reset.css'
import '@/ui/faces.css'
import '@/features/notes/notes.css'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { mountEditor, unmountEditor } from './testing/mount-editor'

// How the note's text sits while it is written: Enter takes the caret to the next line, a short
// breath below, and a line already finished stays as it was while the paragraph grows at its end.

afterEach(() => {
  unmountEditor()
})

const SENTENCE =
  'Uma árvore AVL é uma árvore binária de busca balanceada em que as alturas das duas ' +
  'subárvores de qualquer nó diferem em no máximo um, e quando isso deixa de valer o nó é ' +
  'rebalanceado por rotações simples ou duplas até que a propriedade volte a valer em todo o ' +
  'caminho até a raiz.'

/** The text of each line `paragraph` is drawn on, top to bottom. */
function linesOf(paragraph: Element): string[] {
  const text = paragraph.firstChild
  if (text?.nodeType !== Node.TEXT_NODE) return []
  const value = text.textContent ?? ''
  const range = document.createRange()
  const lines: string[] = []
  let line = ''
  let top: number | null = null
  for (let index = 0; index < value.length; index++) {
    const letter = value.charAt(index)
    range.setStart(text, index)
    range.setEnd(text, index + 1)
    const rects = range.getClientRects()
    const rect = rects[rects.length - 1]
    const at: number | null = rect === undefined ? top : Math.round(rect.top)
    // A space at a break is drawn at the end of the line it ends.
    if (top !== null && at !== top && letter !== ' ') {
      lines.push(line)
      line = ''
    }
    top = at
    line += letter
  }
  lines.push(line)
  return lines
}

/** A note in the editor at the reading measure, as the note screen lays it out. */
async function writing(file: string): Promise<Editor> {
  const { editor } = await mountEditor(createMemoryVaultFS(), file)
  editor.view.dom.style.width = '34em'
  editor.view.focus()
  editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  return editor
}

describe('writing a paragraph', () => {
  it('keeps the lines already finished while the paragraph grows at its end', async () => {
    const editor = await writing('Começo.\n')
    const paragraph = editor.view.dom.querySelector('p')
    if (paragraph === null) throw new Error('no paragraph')
    editor.commands.insertContent(' ')

    const moved: string[] = []
    let before = linesOf(paragraph)
    for (const letter of SENTENCE) {
      editor.commands.insertContent(letter)
      const after = linesOf(paragraph)
      // Every line but the last was finished before this letter: it must not change.
      for (let line = 0; line < before.length - 1; line++) {
        if (after[line] !== before[line]) {
          moved.push(`after "${letter}", line ${String(line + 1)} became "${after[line] ?? ''}"`)
        }
      }
      before = after
    }
    expect(before.length).toBeGreaterThanOrEqual(3)
    expect(moved).toEqual([])
  })

  it('Enter starts the next line a short breath below, closer than to a heading', async () => {
    const editor = await writing('# Título\n\nPrimeira linha.\n')
    await userEvent.keyboard('{Enter}Segunda linha.')
    const [first, second] = [...editor.view.dom.querySelectorAll(':scope > p')]
    if (first === undefined || second === undefined) throw new Error('no two paragraphs')
    const line = parseFloat(getComputedStyle(first).lineHeight)
    const size = parseFloat(getComputedStyle(first).fontSize)
    const pitch = second.getBoundingClientRect().top - first.getBoundingClientRect().top
    // One line and a breath of under half a letter: never a blank line's worth.
    expect(pitch).toBeGreaterThan(line)
    expect(pitch - line).toBeLessThanOrEqual(size * 0.5)

    // A heading keeps its own room above.
    const heading = editor.view.dom.querySelector('h1')
    if (heading === null) throw new Error('no heading')
    await userEvent.keyboard('{Enter}')
    editor.commands.setHeading({ level: 2 })
    await userEvent.keyboard('Seção')
    const h2 = editor.view.dom.querySelector('h2')
    if (h2 === null) throw new Error('no h2')
    const above = h2.getBoundingClientRect().top - second.getBoundingClientRect().bottom
    expect(above).toBeGreaterThan(size)
  })
})
