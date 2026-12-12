import type { VaultPath } from '@/platform/types'
import { pathKey } from '@/vault'

// A note asked for in the notes' editor (`{ name: 'note', path, edit: true }`): an area that shows
// some notes its own way (a lesson, read on its course's screen) leaves such a note in the editor.
// The request lasts until the note has its tab, which keeps it there from then on, and never
// outlives the open vault. Paths are compared as the vault compares them.

const requested = new Set<string>()

/** `path` is about to open in the notes' editor, and must stay there. */
export function requestNoteEdit(path: VaultPath): void {
  requested.add(pathKey(path))
}

export function noteEditRequested(path: VaultPath): boolean {
  return requested.has(pathKey(path))
}

/** The request for `path` is over: the note has its tab. */
export function forgetNoteEdit(path: VaultPath): void {
  requested.delete(pathKey(path))
}

/** Every request is over: the vault they were made in closed. */
export function forgetNoteEdits(): void {
  requested.clear()
}
