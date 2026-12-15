import type { Editor } from '@tiptap/core'
import { Mapping } from '@tiptap/pm/transform'
import type { Transaction } from '@tiptap/pm/state'
import { notesStrings } from '@/features/notes/strings'
import type { LinkSuggestion } from '@/features/notes/workspace/link-directory'
import type { NoteEditorContext } from './context'
import {
  linkFromSelection,
  linkSelection,
  noteTitleFromWords,
  type LinkWords,
} from './link-from-selection'

// What "Criar nota" and "Ligar a uma nota…" do with the selection. The words become the link in
// one transaction of the editor, which hands it to the note's buffer like any typing: the note
// is saved the usual way, and one undo brings the words back.

const text = notesStrings.editor.bar

export type SelectedWords = Extract<LinkWords, { ok: true }>

type Announce = (message: string, tone?: 'positive' | 'negative') => void

/** Puts a link to `target` in place of `words`; false when they are no longer there. */
function writeLink(editor: Editor, words: SelectedWords, target: string): boolean {
  if (editor.isDestroyed) return false
  const tr = linkSelection(editor.state, words, target)
  if (tr === null) return false
  editor.view.dispatch(tr.scrollIntoView())
  return true
}

/** Links the words to a note chosen in the picker, then gives the keys back to the text. */
export function linkToNote(
  editor: Editor,
  words: SelectedWords,
  note: LinkSuggestion,
  announce: Announce,
): void {
  if (!writeLink(editor, words, note.text)) {
    announce(text.linkChanged, 'negative')
    return
  }
  editor.view.focus()
  announce(text.linked(words.words, note.title), 'positive')
}

export type CreateOutcome =
  /** Refused (the reason was announced), failed, or done. */
  | { kind: 'done' }
  /** A note has the words as its title already: the picker offers it instead. */
  | { kind: 'exists'; words: SelectedWords; note: LinkSuggestion }

/**
 * "Criar nota": a note titled by the selected words, in the folder of this one; the words become
 * a link to it, then it opens in a new tab with the keys. A note with that title already is
 * offered instead of a second one. The words are found again after the note is written, through
 * whatever the person typed meanwhile; if they changed, the note stays and no link is written.
 */
export async function createNoteFromSelection(
  editor: Editor,
  context: NoteEditorContext,
  announce: Announce,
): Promise<CreateOutcome> {
  const create = context.createNote
  if (create === undefined) return { kind: 'done' }
  const words = linkFromSelection(editor.state)
  if (!words.ok) {
    announce(text.linkRefused[words.reason], 'negative')
    return { kind: 'done' }
  }
  const title = noteTitleFromWords(words.words)
  if (title === null) {
    announce(text.linkRefused.name, 'negative')
    return { kind: 'done' }
  }
  const from = context.path()
  const existing = context.links.titled?.(title, from) ?? null
  if (existing !== null) return { kind: 'exists', words, note: existing }

  const mapping = new Mapping()
  const follow = ({ transaction }: { transaction: Transaction }) => {
    mapping.appendMapping(transaction.mapping)
  }
  editor.on('transaction', follow)
  let path
  try {
    path = await create(title)
  } catch {
    announce(text.noteFailed, 'negative')
    return { kind: 'done' }
  } finally {
    editor.off('transaction', follow)
  }
  const moved: SelectedWords = {
    ...words,
    from: mapping.map(words.from, 1),
    to: mapping.map(words.to, -1),
  }
  const linked = writeLink(editor, moved, context.linkTextFor(path, context.path()))
  announce(
    linked ? text.noteMade(title) : text.noteMadeUnlinked(title),
    linked ? 'positive' : 'negative',
  )
  context.openNote(path, { focus: true })
  return { kind: 'done' }
}
