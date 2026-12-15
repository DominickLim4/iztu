import { useSyncExternalStore, type ComponentType } from 'react'
import type { NoteAccessoryProps, NoteToolProps, TypedNote, TypedNotes } from '@/kernel'
import type { VaultPath } from '@/platform/types'

// What the app may add to the notes area without the notes knowing what it adds: titles of typed
// notes, and a component shown with notes of a type. (Components for fenced blocks are in the
// editor's context.)

// The props of an accessory and the typed notes are the kernel's, so a module can fill those
// slots without the notes.
export type { NoteAccessoryProps, NoteToolProps, TypedNote, TypedNotes }

/** Components shown with notes of a frontmatter type, by type. */
export type NoteAccessories = Readonly<Record<string, ComponentType<NoteAccessoryProps>>>

/** Controls shown in the header of every note, in order, each under its key. */
export type NoteTools = readonly { key: string; Tool: ComponentType<NoteToolProps> }[]

const NO_SUBSCRIBE = () => () => undefined
const NO_NOTE = () => null

/** The type and title of `path`, re-rendering when the app learns something new. */
export function useTypedNote(types: TypedNotes | null, path: VaultPath): TypedNote | null {
  return useSyncExternalStore(
    types === null ? NO_SUBSCRIBE : (listener) => types.subscribe(listener),
    types === null ? NO_NOTE : () => types.get(path),
  )
}

const NO_VERSION = () => 0

/** Re-renders whenever the app's typed notes change; the version is only a signal. */
export function useTypedNotesVersion(types: TypedNotes | null): number {
  return useSyncExternalStore(
    types === null ? NO_SUBSCRIBE : (listener) => types.subscribe(listener),
    types === null ? NO_VERSION : () => types.version(),
  )
}

/**
 * The own titles of plain notes (`title:` in the frontmatter, written when the file name cannot
 * hold the title: 'Aula #1' in 'Aula 1.md'), as the notes' link directory keeps them from the index.
 */
export interface NoteTitles {
  /** The note's own title; null for a note named by its file (or not known yet). */
  titleOf(path: VaultPath): string | null
  /** Changes whenever what `titleOf` answers may have changed. */
  revision(): number
  subscribe(listener: () => void): () => void
}

const NO_REVISION = () => 0

/** Re-renders whenever the own titles may have changed; the revision is only a signal. */
export function useNoteTitlesRevision(titles: NoteTitles | null): number {
  return useSyncExternalStore(
    titles === null ? NO_SUBSCRIBE : (listener) => titles.subscribe(listener),
    titles === null ? NO_REVISION : () => titles.revision(),
  )
}

/** A note's file name without '.md': its title when it gives itself none. */
export function fileTitle(path: VaultPath): string {
  return path.slice(path.lastIndexOf('/') + 1).replace(/\.md$/i, '')
}

/**
 * The name a note is shown by: its typed title (a lesson, a roadmap), else its own title (`title:`),
 * else its file name without '.md'.
 */
export function shownTitle(
  typed: TypedNote | null,
  path: VaultPath,
  own: string | null = null,
): string {
  return typed?.title ?? own ?? fileTitle(path)
}
