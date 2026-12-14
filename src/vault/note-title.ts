import { isVaultFsError, type Stat, type VaultFS, type VaultPath } from '@/platform/types'
import {
  frontmatterKeyValue,
  frontmatterYamlOf,
  setFrontmatterYaml,
  type FrontmatterEditResult,
  type FrontmatterRefusal,
} from './frontmatter-edit'
import { findFrontmatter } from './frontmatter-block'
import { noteFileName } from './names'

// A note's title is its file name without '.md', unless the person typed one a file name cannot
// hold: 'Aula #1', 'O que é?', 'Entrada/saída', 'Hora: 10' (see noteFileName, which turns those
// characters into spaces so the file and every wikilink to it work everywhere). Then the title is
// kept in the note itself, one line of its frontmatter, `title: "Aula #1"`, and only then: a title
// the file name says needs no line, and going back to one takes the line away. Obsidian reads the
// same key. Writing changes that line alone (see setFrontmatterYaml); everything else stays byte
// for byte. Pure text rules, no YAML library: page code may use it. The index reads the same key
// with its YAML reader (NoteMeta.title, for notes without a `type`).

export const TITLE_KEY = 'title'

/** A title as the app keeps it: Unicode composed, no spaces at the ends nor in runs. */
export function cleanTitle(title: string): string {
  return title.normalize('NFC').trim().replace(/\s+/gu, ' ')
}

/**
 * Whether `title` must be written in the note to be shown as typed: true when the file name the
 * vault gives it (noteFileName) does not say it ('Aula #1' is in 'Aula 1.md'). False for an empty
 * title and for one the file name says exactly.
 */
export function titleNeedsKey(title: string): boolean {
  const clean = cleanTitle(title)
  if (clean === '') return false
  return noteFileName(clean) !== `${clean}.md`
}

/** The title written in a note's frontmatter (`title:`), or null when it has none it can read. */
export function noteOwnTitle(text: string): string | null {
  const value = frontmatterKeyValue(text, TITLE_KEY)
  if (value === null) return null
  const clean = cleanTitle(value)
  return clean === '' ? null : clean
}

/**
 * The note `text` with its `title` line set to `title` (null removes it), changing only that line:
 * the frontmatter is created when there is none, and removed when it held only that line. Refused,
 * nothing changed, when that line cannot be edited on its own.
 */
export function withNoteTitle(text: string, title: string | null): FrontmatterEditResult {
  const clean = title === null ? null : cleanTitle(title)
  const wanted = clean === '' ? null : clean
  if (wanted !== null && noteOwnTitle(text) === wanted) return { ok: true, text, changed: false }
  return setFrontmatterYaml(text, TITLE_KEY, wanted === null ? null : frontmatterYamlOf(wanted))
}

export type TitleWriteResult =
  /** Written (`changed`), or already so (nothing written); the note's stat now. */
  | { status: 'saved'; stat: Stat; changed: boolean }
  /** No such note (moved, deleted, or a folder took its place); nothing written. */
  | { status: 'missing' }
  /** The frontmatter cannot be edited line by line (see FrontmatterRefusal); nothing written. */
  | { status: 'refused'; reason: FrontmatterRefusal }
  /** The note changed again under every attempt; nothing written. */
  | { status: 'changed' }

/** What follows the frontmatter (the whole text without one). */
function bodyOf(text: string): string {
  return text.slice(findFrontmatter(text)?.end ?? 0)
}

/** Attempts in a row when another tab or device keeps changing the note meanwhile. */
const MAX_ATTEMPTS = 3

/**
 * Sets (or with null removes) the `title` line of the note at `path`. Each attempt reads the note,
 * changes only that line and writes it only over the version read (`ifUnchanged`); a change made
 * meanwhile is kept and the line set again on it. The body is never rewritten (checked before
 * writing). Whoever holds unsaved text of the note must save it first. A path that is not a note
 * throws TypeError; other storage errors are passed on.
 */
export async function writeNoteTitle(
  fs: VaultFS,
  path: VaultPath,
  title: string | null,
): Promise<TitleWriteResult> {
  if (!/\.md$/iu.test(path)) throw new TypeError(`not a note: ${path}`)
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let read: { text: string; stat: Stat }
    try {
      read = await fs.readText(path)
    } catch (error) {
      if (isVaultFsError(error, 'not-found')) return { status: 'missing' }
      throw error
    }
    const edited = withNoteTitle(read.text, title)
    if (!edited.ok) return { status: 'refused', reason: edited.reason }
    if (!edited.changed) return { status: 'saved', stat: read.stat, changed: false }
    if (bodyOf(edited.text) !== bodyOf(read.text)) {
      throw new Error(`the title of ${path} could not be written on its own line; nothing written`)
    }
    try {
      const stat = await fs.write(path, edited.text, { ifUnchanged: read.stat })
      return { status: 'saved', stat, changed: true }
    } catch (error) {
      if (isVaultFsError(error, 'exists') || isVaultFsError(error, 'not-found')) {
        return { status: 'missing' }
      }
      if (!isVaultFsError(error, 'changed')) throw error
    }
  }
  return { status: 'changed' }
}
