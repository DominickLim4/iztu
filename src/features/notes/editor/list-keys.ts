import { Extension } from '@tiptap/core'
import { joinTextblockBackward } from '@tiptap/pm/commands'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'

// Leaving a list and coming back. Enter in an item with text makes the next item, and Enter in an
// empty item ends the list on a plain line: both are the list items' own keys. What they miss is
// the way back: Backspace at the start of a plain line right after a list wrapped the line in a
// new item (ProseMirror's joinBackward tries that before anything else), so the empty item and its
// number came back. Here the line joins the end of the list's last item instead.

const LIST_TYPES = new Set(['bulletList', 'orderedList', 'taskList'])

/** The textblock `node` ends with, at any depth; null when it ends with something else. */
function lastTextblock(node: ProseMirrorNode): ProseMirrorNode | null {
  let current: ProseMirrorNode | null = node
  while (current !== null && !current.isTextblock) current = current.lastChild
  return current
}

/**
 * With the cursor at the start of a paragraph that comes right after a list, joins the paragraph
 * to the end of the list's last item (an empty paragraph just goes), with the cursor where they
 * meet. Does nothing (false) anywhere else, and when the list ends with something other than a
 * paragraph (a code block keeps its text to itself).
 */
export function backIntoList(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  const { selection } = state
  if (!selection.empty) return false
  const { $from } = selection
  if ($from.parent.type.name !== 'paragraph' || $from.parentOffset !== 0 || $from.depth < 1) {
    return false
  }
  const index = $from.index($from.depth - 1)
  if (index === 0) return false
  const before = $from.node($from.depth - 1).child(index - 1)
  if (!LIST_TYPES.has(before.type.name)) return false
  if (lastTextblock(before)?.type.name !== 'paragraph') return false
  return joinTextblockBackward(state, dispatch)
}

/** Backspace at the start of the line after a list goes back to the end of its last item. */
export const ListKeys = Extension.create({
  name: 'noteListKeys',
  // Before the editor's own Backspace, which would wrap the line in a new item.
  priority: 200,
  addKeyboardShortcuts() {
    const back = () => backIntoList(this.editor.state, this.editor.view.dispatch)
    return { Backspace: back, 'Shift-Backspace': back, 'Mod-Backspace': back }
  },
})
