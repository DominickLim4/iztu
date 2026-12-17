import { lazy } from 'react'
import type { LiveFencedBlocks } from '@/kernel'
import type { WireUiNode } from '@/plugins'

// The fenced blocks plugins draw in notes, as the notes see them (the kernel's live blocks): which
// languages are drawn now, and a component that draws one. In the first load, light: the runtime
// (on demand) says which plugin draws which language while it runs; the component that asks it
// loads with the first block.

/** What draws the blocks of one language: a running plugin. */
export interface BlockDrawer {
  pluginId: string
  /** The plugin's name, on the block's frame. */
  name: string
  /** Its notesRead folders: a link it draws opens only a note inside them. */
  notesRead: readonly string[]
  /** The block's tree from its text; rejects when the plugin is late, fails or stopped. */
  draw(source: string): Promise<WireUiNode>
}

const drawers = new Map<string, BlockDrawer>()
const listeners = new Set<() => void>()
let version = 0

function changed(): void {
  version += 1
  for (const listener of [...listeners]) listener()
}

/** The runtime's side: who draws what. */
export const pluginBlockDrawers = {
  get: (language: string): BlockDrawer | undefined => drawers.get(language),
  /** Gives `language` to `drawer`; the plugin that draws it already when another does. */
  claim(language: string, drawer: BlockDrawer): BlockDrawer | null {
    const holder = drawers.get(language)
    if (holder !== undefined && holder.pluginId !== drawer.pluginId) return holder
    drawers.set(language, drawer)
    changed()
    return null
  },
  /** Takes back every language of a plugin that stopped. */
  release(pluginId: string): void {
    let any = false
    for (const [language, drawer] of drawers) {
      if (drawer.pluginId !== pluginId) continue
      drawers.delete(language)
      any = true
    }
    if (any) changed()
  },
}

export const pluginBlocks: LiveFencedBlocks = {
  has: (language) => drawers.has(language),
  version: () => version,
  subscribe(listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  Block: lazy(() =>
    import('./FencedBlock').then((loaded) => ({ default: loaded.PluginFencedBlock })),
  ),
}
