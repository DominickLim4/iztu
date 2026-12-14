import type { VaultPath } from '@/platform/types'
import { pathKey } from './paths'

// Where a track's file is, apart from reading it (tracks.ts): a page that only asks whether a path
// is a track's does not load the reader with it.

export const TRACKS_DIR = 'tracks'

/** True for a Markdown file anywhere under tracks/. */
export function isTrackPath(path: VaultPath): boolean {
  const parts = path.split('/')
  return (
    parts.length >= 2 &&
    pathKey(parts[0] ?? '') === TRACKS_DIR &&
    path.toLowerCase().endsWith('.md')
  )
}
