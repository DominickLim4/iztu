import type { Editor, JSONContent } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createMemoryVaultFS } from '@/platform/memory/memory'
import { parseMarkdown, serializeMarkdown } from '@/features/notes/markdown/codec'
import { mountEditor, savedText, settle, unmountEditor } from './testing/mount-editor'

// Enter and Backspace in lists (numbered, bullet and task), in the real editor, checked by what
// lands in the file and by the file read back through the codec:
// - Enter in an item with text makes the next item (8 → 9);
// - Enter in an empty item ends the list: the line becomes a plain paragraph, with no number;
// - Backspace at the start of that plain line goes back to the end of the item before, without
//   making the empty item (and its number) again; text on the line joins that item.

afterEach(() => {
  unmountEditor()
})

const LISTS = [
  { kind: 'numbered', file: '8. oito\n', item: (text: string) => `8. ${text}`, next: '9. ' },
  { kind: 'bullet', file: '- oito\n', item: (text: string) => `- ${text}`, next: '- ' },
  { kind: 'task', file: '- [ ] oito\n', item: (text: string) => `- [ ] ${text}`, next: '- [ ] ' },
] as const

/** The top-level blocks of the document, as names. */
function blocks(editor: Editor): string[] {
  const names: string[] = []
  editor.state.doc.forEach((node) => names.push(node.type.name))
  return names
}

/** How many items the document's lists hold, at any depth. */
function items(editor: Editor): number {
  let count = 0
  editor.state.doc.descendants((node) => {
    if (node.type.name === 'listItem' || node.type.name === 'taskItem') count++
    return true
  })
  return count
}

/** The text of the cursor's block before the cursor. */
function beforeCaret(editor: Editor): string {
  const { $from } = editor.state.selection
  return $from.parent.textContent.slice(0, $from.parentOffset)
}

/** Puts the cursor at the start of the top-level paragraph holding `text`. */
function caretAtStartOf(editor: Editor, text: string): void {
  let at = -1
  editor.state.doc.forEach((node, offset) => {
    if (at === -1 && node.type.name === 'paragraph' && node.textContent.includes(text)) {
      at = offset + 1
    }
  })
  if (at === -1) throw new Error(`no paragraph with ${text}`)
  editor.view.focus()
  editor.commands.setTextSelection(at)
}

/** The saved file reads back, through the codec, as the editor's document, and writes the same. */
function expectRoundTrip(editor: Editor, saved: string): void {
  // The editor's schema is the codec's (noteSchemaExtensions); nodes compare within one schema.
  const read = editor.schema.nodeFromJSON(parseMarkdown(saved))
  expect(read.toJSON()).toEqual(editor.state.doc.toJSON())
  expect(serializeMarkdown(read.toJSON() as JSONContent)).toBe(saved)
}

async function typeAtEnd(file: string, keys: string) {
  const mounted = await mountEditor(createMemoryVaultFS(), file)
  // The view takes the focus now; the command's own focus waits for the next frame.
  mounted.editor.view.focus()
  mounted.editor.commands.setTextSelection(mounted.editor.state.doc.content.size - 1)
  await userEvent.keyboard(keys)
  return mounted
}

describe.each(LISTS)('a $kind list', ({ file, item, next }) => {
  it('Enter in an item with text makes the next item', async () => {
    const { editor, buffer, fs } = await typeAtEnd(file, '{Enter}nove')
    await settle(buffer)

    const saved = await savedText(fs)
    expect(saved).toBe(`${item('oito')}\n${next}nove\n`)
    expect(items(editor)).toBe(2)
    expectRoundTrip(editor, saved)
  })

  it('Enter in the empty item ends the list on a plain line', async () => {
    const { editor, buffer, fs } = await typeAtEnd(file, '{Enter}{Enter}')
    await settle(buffer)

    expect(blocks(editor)).toEqual([editor.state.doc.firstChild?.type.name, 'paragraph'])
    expect(items(editor)).toBe(1)
    // The focus stays in the note's text, and the cursor's line is out of the list in the page
    // itself, which is what a screen reader follows.
    expect(document.activeElement).toBe(editor.view.dom)
    const line = document.getSelection()?.anchorNode
    const lineElement = line instanceof Element ? line : line?.parentElement
    expect(lineElement?.closest('p')).not.toBeNull()
    expect(lineElement?.closest('ol, ul, li')).toBeNull()
    // The empty line is no item and writes nothing.
    expect(await savedText(fs)).toBe(`${item('oito')}\n`)

    await userEvent.keyboard('fora')
    await settle(buffer)
    const saved = await savedText(fs)
    expect(saved).toBe(`${item('oito')}\n\nfora\n`)
    expectRoundTrip(editor, saved)
  })

  it('Backspace on the empty plain line goes back to the end of the item, making no item', async () => {
    const { editor, buffer, fs } = await typeAtEnd(file, '{Enter}{Enter}{Backspace}')

    expect(items(editor)).toBe(1)
    expect(blocks(editor)).toHaveLength(1)
    expect(beforeCaret(editor)).toBe('oito')

    await userEvent.keyboard('!')
    await settle(buffer)
    const saved = await savedText(fs)
    expect(saved).toBe(`${item('oito!')}\n`)
    expectRoundTrip(editor, saved)
  })

  it.each(['{Backspace}', '{Shift>}{Backspace}{/Shift}'])(
    '%s at the start of a plain line with text joins it to the end of the item',
    async (key) => {
      const { editor, buffer, fs } = await typeAtEnd(file, '{Enter}{Enter}fora')
      caretAtStartOf(editor, 'fora')
      await userEvent.keyboard(key)

      expect(items(editor)).toBe(1)
      expect(blocks(editor)).toHaveLength(1)
      expect(beforeCaret(editor)).toBe('oito')

      await userEvent.keyboard(' e ')
      await settle(buffer)
      const saved = await savedText(fs)
      expect(saved).toBe(`${item('oito e fora')}\n`)
      expectRoundTrip(editor, saved)
    },
  )
})

describe('lists, more cases', () => {
  it('a checked task makes an unchecked one on Enter', async () => {
    const { buffer, fs } = await typeAtEnd('- [x] feito\n', '{Enter}depois')
    await settle(buffer)

    expect(await savedText(fs)).toBe('- [x] feito\n- [ ] depois\n')
  })

  it('Backspace after a nested list goes back to the end of its last item', async () => {
    const { editor, buffer, fs } = await mountEditor(createMemoryVaultFS(), '- a\n  - b\n\nfora\n')
    caretAtStartOf(editor, 'fora')
    await userEvent.keyboard('{Backspace}')

    expect(items(editor)).toBe(2)
    expect(beforeCaret(editor)).toBe('b')
    await settle(buffer)
    const saved = await savedText(fs)
    expect(saved).toBe('- a\n  - bfora\n')
    expectRoundTrip(editor, saved)
  })

  it('Backspace keeps the line out of a code block that ends the list', async () => {
    const file = '- item\n\n  ```\n  x = 1\n  ```\n\nfora\n'
    const { editor, buffer, fs } = await mountEditor(createMemoryVaultFS(), file)
    caretAtStartOf(editor, 'fora')
    await userEvent.keyboard('{Backspace}')
    await settle(buffer)

    let code = ''
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'codeBlock') code = node.textContent
      return true
    })
    expect(code).toBe('x = 1')
    expect(await savedText(fs)).not.toMatch(/x = 1fora/)
  })

  it('Backspace at the start of a plain line after another paragraph still joins them', async () => {
    const { editor, buffer, fs } = await mountEditor(createMemoryVaultFS(), 'um\n\ndois\n')
    caretAtStartOf(editor, 'dois')
    await userEvent.keyboard('{Backspace}')
    await settle(buffer)

    expect(await savedText(fs)).toBe('umdois\n')
  })
})
