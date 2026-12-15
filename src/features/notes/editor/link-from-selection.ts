import type { Mark, Node as ProseMirrorNode } from '@tiptap/pm/model'
import { TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import { cleanTitle, isLinkAlias, noteFileName } from '@/vault'

// "Criar nota" and "Ligar a uma nota…" (link the selection to a note): the words selected in one
// line of text become a link node. The words stay as typed: they are the link's alias whenever
// they are not its target, '[[Animais|patinho]]', the form Obsidian reads too. One transaction
// replaces them, so one undo brings the words back.

/** The longest run of words that becomes a link (and a note's title). */
export const LINK_WORDS_MAX = 120

/**
 * Why the selection cannot become a link: `empty`, nothing (or only spaces) selected; `blocks`, it
 * spans more than one block or line; `kind`, it is not in a paragraph or a title; `code`, it is
 * code; `link`, it holds or touches a link (or an image); `inline`, it holds something other
 * than words (text kept as written, a line break); `chars`, a bracket or a bar, which would end
 * or split the link; `long`, more than LINK_WORDS_MAX characters.
 */
export type LinkRefusal =
  'empty' | 'blocks' | 'kind' | 'code' | 'link' | 'inline' | 'chars' | 'long'

export type LinkWords =
  | {
      ok: true
      /** The selected words, without the spaces around them. */
      words: string
      from: number
      to: number
      /** The formatting every word has (bold, italic…), which the link keeps. */
      marks: readonly Mark[]
    }
  | { ok: false; reason: LinkRefusal }

function refuse(reason: LinkRefusal): LinkWords {
  return { ok: false, reason }
}

/** Marks that say how text was written, not how it looks: the link does not carry them. */
const SOURCE_MARKS = new Set(['sourceForm'])

/** Whether `state`'s selection can become a link, and the words it would show. */
export function linkFromSelection(state: EditorState): LinkWords {
  const { selection, doc } = state
  if (selection.empty) return refuse('empty')
  const { $from, $to } = selection
  if (!$from.sameParent($to)) return refuse('blocks')
  const block = $from.parent
  if (block.type.spec.code === true) return refuse('code')
  if (block.type.name !== 'paragraph' && block.type.name !== 'heading') return refuse('kind')

  // The spaces at the edges of the selection stay outside the link.
  const charAt = (pos: number) => doc.textBetween(pos, pos + 1, '\n', '￼')
  let from = $from.pos
  let to = $to.pos
  while (from < to && charAt(from).trim() === '') from++
  while (to > from && charAt(to - 1).trim() === '') to--
  if (from === to) return refuse('empty')

  // The words are inline nodes of one block (a paragraph in a list item, a cell, a quote).
  const pieces: ProseMirrorNode[] = []
  doc.nodesBetween(from, to, (node) => {
    if (node.isInline) pieces.push(node)
    return !node.isInline
  })
  let marks: readonly Mark[] | null = null
  for (const node of pieces) {
    if (!node.isText) {
      return refuse(node.type.name === 'wikiLink' || node.type.name === 'image' ? 'link' : 'inline')
    }
    for (const mark of node.marks) {
      if (mark.type.name === 'link') return refuse('link')
      if (mark.type.spec.code === true || mark.type.name === 'code') return refuse('code')
      if (mark.type.name === 'rawText') return refuse('inline')
    }
    const own = node.marks.filter((mark) => !SOURCE_MARKS.has(mark.type.name))
    marks = marks === null ? own : marks.filter((mark) => mark.isInSet(own))
  }

  const words = doc.textBetween(from, to, '\n', '￼')
  if (/[\r\n]/u.test(words)) return refuse('blocks')
  if (!isLinkAlias(words)) return refuse('chars')
  if (words.length > LINK_WORDS_MAX) return refuse('long')
  return { ok: true, words, from, to, marks: marks ?? [] }
}

/**
 * The transaction that puts a link to `target` in place of the words: one step, the words as the
 * alias unless they are the target, the cursor right after the link. Null when the document no
 * longer holds those words there (it changed meanwhile) or has no link node.
 */
export function linkSelection(
  state: EditorState,
  words: Extract<LinkWords, { ok: true }>,
  target: string,
): Transaction | null {
  const type = state.schema.nodes['wikiLink']
  if (type === undefined) return null
  if (words.to > state.doc.content.size) return null
  if (state.doc.textBetween(words.from, words.to, '\n', '￼') !== words.words) return null
  const node = type.create(
    { target, heading: null, alias: words.words === target ? null : words.words, embed: false },
    null,
    words.marks,
  )
  const tr = state.tr.replaceWith(words.from, words.to, node)
  tr.setSelection(TextSelection.create(tr.doc, words.from + node.nodeSize))
  return tr
}

/** The title of a note named by the words; null when no file name can be made of them. */
export function noteTitleFromWords(words: string): string | null {
  const title = cleanTitle(words)
  return title === '' || noteFileName(title) === null ? null : title
}

/**
 * The link to a note chosen from the list: its link text (the name, or the path when the name is
 * not unique) and, when that is not how the note is titled ('Aula 1' for 'Aula #1', a path), the
 * title as the alias, so the link reads as the note's title: '[[Aula 1|Aula #1]]'. An embed shows
 * the note itself, so it takes no alias.
 */
export function noteLink(
  note: { title: string; text: string },
  embed = false,
): { target: string; alias: string | null } {
  const alias = !embed && note.title !== note.text && isLinkAlias(note.title) ? note.title : null
  return { target: note.text, alias }
}
