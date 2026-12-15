import { getSchema, type JSONContent } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { EditorState, TextSelection } from '@tiptap/pm/state'
import { describe, expect, it } from 'vitest'
import { extractWikiLinks } from '@/vault'
import { parseMarkdown, serializeMarkdown } from '@/features/notes/markdown/codec'
import { noteSchemaExtensions } from '@/features/notes/markdown/extensions'
import {
  LINK_WORDS_MAX,
  linkFromSelection,
  linkSelection,
  noteLink,
  noteTitleFromWords,
  type LinkRefusal,
} from './link-from-selection'

// "Criar nota" and "Ligar a uma nota…": the words selected in one line of text become a link to a
// note, written with the words as its alias when they are not the link's target, so the text reads
// as before ('O [[Animais|patinho]] nada.'). What cannot be a link's words is refused with a reason.

const schema = getSchema(noteSchemaExtensions())

function stateOf(body: string): EditorState {
  return EditorState.create({ schema, doc: schema.nodeFromJSON(parseMarkdown(body)) })
}

/** Where the first `needle` starts and ends in the text of a block, across its formatting. */
function rangeOf(doc: ProseMirrorNode, needle: string): { from: number; to: number } {
  const found: { from: number; to: number }[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const at = node.textContent.indexOf(needle)
    if (at !== -1) found.push({ from: pos + 1 + at, to: pos + 1 + at + needle.length })
    return false
  })
  const first = found[0]
  if (first === undefined) throw new Error(`no "${needle}" in the document`)
  return first
}

function select(state: EditorState, from: number, to: number): EditorState {
  return state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to)))
}

function selectText(body: string, needle: string): EditorState {
  const state = stateOf(body)
  const { from, to } = rangeOf(state.doc, needle)
  return select(state, from, to)
}

function refusal(state: EditorState): LinkRefusal | null {
  const result = linkFromSelection(state)
  return result.ok ? null : result.reason
}

/** The body after linking `needle` to `target`, as the codec writes it. */
function linked(body: string, needle: string, target: string): string {
  const state = selectText(body, needle)
  const words = linkFromSelection(state)
  if (!words.ok) throw new Error(`refused: ${words.reason}`)
  const tr = linkSelection(state, words, target)
  if (tr === null) throw new Error('not linked')
  return serializeMarkdown(state.apply(tr).doc.toJSON() as JSONContent)
}

describe('the words a link can be made of', () => {
  it('takes the words of one line, without the spaces at the edges', () => {
    const state = selectText('O patinho nada.\n', ' patinho ')
    expect(linkFromSelection(state)).toMatchObject({ ok: true, words: 'patinho' })
  })

  it('works in a title, a list item, a quote and a table cell', () => {
    expect(refusal(selectText('# O patinho\n', 'patinho'))).toBeNull()
    expect(refusal(selectText('- o patinho\n- outro\n', 'patinho'))).toBeNull()
    expect(refusal(selectText('> o patinho\n', 'patinho'))).toBeNull()
    expect(refusal(selectText('| Bicho |\n| - |\n| patinho |\n', 'patinho'))).toBeNull()
  })

  it('refuses nothing selected, or only spaces', () => {
    const state = stateOf('O patinho nada.\n')
    expect(refusal(select(state, 3, 3))).toBe('empty')
    const space = rangeOf(state.doc, ' ')
    expect(refusal(select(state, space.from, space.to))).toBe('empty')
  })

  it('refuses words of two paragraphs or of two lines of one paragraph', () => {
    const two = stateOf('Primeiro patinho.\n\nSegundo patinho.\n')
    expect(refusal(select(two, rangeOf(two.doc, 'patinho').from, two.doc.content.size - 2))).toBe(
      'blocks',
    )
    // A soft line break stays in the paragraph's text.
    expect(refusal(selectText('o patinho\nnada\n', 'patinho\nnada'))).toBe('blocks')
  })

  it('refuses code: a code block or inline code', () => {
    expect(refusal(selectText('```\nconst patinho = 1\n```\n', 'patinho'))).toBe('code')
    expect(refusal(selectText('O `patinho` nada.\n', 'patinho'))).toBe('code')
  })

  it('refuses words that hold or touch a link already', () => {
    expect(refusal(selectText('O [patinho](https://exemplo.org) nada.\n', 'patinho'))).toBe('link')
    const state = stateOf('O [[Animais]] nada.\n')
    // From "O" over the link to "nada".
    expect(refusal(select(state, 1, state.doc.content.size - 1))).toBe('link')
  })

  it('refuses words a link cannot show: brackets or a bar', () => {
    expect(refusal(selectText('Use a[0] aqui.\n', 'a[0]'))).toBe('chars')
    expect(refusal(selectText('Use a|b aqui.\n', 'a|b'))).toBe('chars')
  })

  it(`refuses more than ${String(LINK_WORDS_MAX)} characters`, () => {
    const long = 'palavra '.repeat(30).trim()
    expect(refusal(selectText(`${long}.\n`, long))).toBe('long')
  })
})

describe('turning the words into a link', () => {
  it('writes the words as the alias when they are not the target', () => {
    const body = linked('O patinho nada.\n', 'patinho', 'Animais')
    expect(body).toBe('O [[Animais|patinho]] nada.\n')
    expect(extractWikiLinks(body)).toMatchObject([{ target: 'Animais', alias: 'patinho' }])
  })

  it('writes no alias when the words are the target', () => {
    expect(linked('O patinho nada.\n', 'patinho', 'patinho')).toBe('O [[patinho]] nada.\n')
  })

  it('keeps formatting that covers every word, and only that', () => {
    expect(linked('O **patinho** nada.\n', 'patinho', 'Animais')).toBe(
      'O **[[Animais|patinho]]** nada.\n',
    )
    expect(linked('O **pati**nho nada.\n', 'patinho', 'Animais')).toBe(
      'O [[Animais|patinho]] nada.\n',
    )
  })

  it('is one step, leaves the cursor after the link, and refuses words that changed', () => {
    const state = selectText('O patinho nada.\n', 'patinho')
    const words = linkFromSelection(state)
    if (!words.ok) throw new Error('refused')
    const tr = linkSelection(state, words, 'Animais')
    expect(tr?.steps).toHaveLength(1)
    const after = state.apply(tr ?? state.tr)
    expect(after.selection.empty).toBe(true)
    expect(after.selection.from).toBe(words.from + 1)

    const edited = state.apply(state.tr.insertText('X', words.from + 1))
    expect(linkSelection(edited, words, 'Animais')).toBeNull()
  })
})

describe('the title of a note made from the words', () => {
  it('is the words, cleaned, even with characters a file name cannot hold', () => {
    expect(noteTitleFromWords('patinho')).toBe('patinho')
    expect(noteTitleFromWords('Aula   #1')).toBe('Aula #1')
    expect(noteTitleFromWords('O que é?')).toBe('O que é?')
  })

  it('is refused for words with nothing a file name can hold', () => {
    expect(noteTitleFromWords('###')).toBeNull()
    expect(noteTitleFromWords('???')).toBeNull()
  })
})

describe('the link the [[ list writes for a note', () => {
  // A note titled with what its file name cannot hold ('Aula #1' in 'Aula 1.md') is linked by
  // its file name and reads as its title; so is a note linked by its path.
  it("shows the note's title when the link text is something else", () => {
    expect(noteLink({ title: 'Aula #1', text: 'Aula 1' })).toEqual({
      target: 'Aula 1',
      alias: 'Aula #1',
    })
    expect(noteLink({ title: 'Árvore', text: 'notes/a/Árvore' })).toEqual({
      target: 'notes/a/Árvore',
      alias: 'Árvore',
    })
  })

  it('adds nothing when the link already reads as the title, for an embed, or for a title a link cannot show', () => {
    expect(noteLink({ title: 'Grafos', text: 'Grafos' })).toEqual({ target: 'Grafos', alias: null })
    expect(noteLink({ title: 'Aula #1', text: 'Aula 1' }, true)).toEqual({
      target: 'Aula 1',
      alias: null,
    })
    expect(noteLink({ title: 'Vetor [0]', text: 'Vetor 0' })).toEqual({
      target: 'Vetor 0',
      alias: null,
    })
  })
})
