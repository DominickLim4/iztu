import type { Announce, FilePreview } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { isDrawingPath } from '@/vault'
import type { DrawingPreviews, DrawingsRuntime } from './index'
import { drawingsLabels as text } from './labels'

// What the definition's parts (the command, the file kind's "create" and its previews in the notes)
// reach of the provider, which holds the open vault's drawings: the provider attaches itself while
// it is mounted, and these wait for it. Light: the drawings' code is only a type here.

export interface LoadedDrawings {
  module: typeof import('./index')
  runtime: DrawingsRuntime
  previews: DrawingPreviews
}

export interface DrawingsLink {
  /** Loads the feature and makes the runtime of the open vault (once). */
  ensure: () => Promise<LoadedDrawings>
  announce: Announce
}

let attached: DrawingsLink | null = null
let waiting: ((link: DrawingsLink) => void)[] = []

/** The provider's link, until the returned function is called (a new vault, the shell gone). */
export function attachDrawings(link: DrawingsLink): () => void {
  attached = link
  const called = waiting
  waiting = []
  for (const resolve of called) resolve(link)
  return () => {
    if (attached === link) attached = null
  }
}

/** The provider's link, now or once it is mounted. */
function linked(): Promise<DrawingsLink> {
  if (attached !== null) return Promise.resolve(attached)
  return new Promise((resolve) => {
    waiting.push(resolve)
  })
}

/** Creates an empty drawing (in drawings/ unless a folder is given) and gives its path. */
export async function createDrawing(dir: VaultPath | null): Promise<VaultPath> {
  const { ensure } = await linked()
  return (await ensure()).runtime.create(dir ?? undefined)
}

/** Says on the status line that a drawing could not be created. */
export function announceCreateFailed(): void {
  void linked().then(({ announce }) => {
    announce(text.createFailed, 'negative')
  })
}

/**
 * The preview of an embedded drawing in a note: a slot that stands in at once and fills in when
 * the drawings feature has loaded. Files that are not drawings get none (the notes show a chip).
 */
export function previewDrawing(path: VaultPath, label: string): FilePreview | null {
  if (!isDrawingPath(path)) return null
  const element = document.createElement('span')
  element.className = 'drawing-embed-slot'
  let inner: FilePreview | null = null
  let destroyed = false
  linked()
    .then(({ ensure }) => ensure())
    .then(
      ({ previews }) => {
        if (destroyed) return
        inner = previews.create(path, label)
        if (inner !== null) element.replaceChildren(inner.element)
      },
      () => {
        element.textContent = text.previewFailed
      },
    )
  return {
    element,
    destroy() {
      destroyed = true
      inner?.destroy()
    },
  }
}
