import type { VaultPath } from '@/platform/types'
import { DRAWING_EXTENSION, isDrawingPath, normalizePath } from '@/vault'

// Where a drawing lives in the address bar: '#/desenhos/<its path>', each name of the path encoded
// (the shell encodes the segments `format` gives). A drawing may be in any folder of the vault.

export const DRAWINGS_ID = 'drawings'
export const DRAWINGS_SLUG = 'desenhos'

/** The drawing a pane shows; null for an address under the segment that names none. */
export type DrawingLocation = VaultPath | null

/** The drawing at the path the address names; null unless it is a vault path to a drawing. */
export function parseDrawing(path: readonly string[]): DrawingLocation {
  if (path.length === 0) return null
  try {
    const normalized = normalizePath(path.join('/'))
    return normalized !== '' && isDrawingPath(normalized) ? normalized : null
  } catch {
    return null
  }
}

export function formatDrawing(location: DrawingLocation): { path: readonly string[]; query: '' } {
  return { path: location === null ? [] : location.split('/'), query: '' }
}

/** A drawing's name, without its folder nor its extension. */
export function drawingName(path: VaultPath): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name.toLowerCase().endsWith(DRAWING_EXTENSION)
    ? name.slice(0, -DRAWING_EXTENSION.length)
    : name
}
