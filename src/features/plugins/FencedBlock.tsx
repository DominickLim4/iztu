import { Puzzle } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { LiveFencedBlockProps } from '@/kernel'
import { PluginCallError, type WireUiNode } from '@/plugins'
import { pluginBlockDrawers, type BlockDrawer } from './live-blocks'
import { PanelTree } from './PanelTree'
import { pluginStrings as text } from './strings'
import './plugins.css'

// A fenced block a plugin draws in a note (```contagem): the plugin gets the block's text, the
// note's own, and answers with a still tree (no button, no field), which the app draws inside a
// frame that names the plugin. The note's text is never changed by it. A plugin that is late, fails
// or answers with what a note cannot show gives the block up: it shows as code, with why.

/** Trees already drawn, by drawer (a plugin as it runs now) and text: a note drawn again asks none. */
const drawn = new WeakMap<BlockDrawer, Map<string, WireUiNode>>()
const KEPT = 100

function remembered(drawer: BlockDrawer): Map<string, WireUiNode> {
  let trees = drawn.get(drawer)
  if (trees === undefined) {
    trees = new Map()
    drawn.set(drawer, trees)
  }
  return trees
}

function remember(drawer: BlockDrawer, source: string, tree: WireUiNode): void {
  const trees = remembered(drawer)
  trees.delete(source)
  trees.set(source, tree)
  if (trees.size > KEPT) {
    const [oldest] = trees.keys()
    if (oldest !== undefined) trees.delete(oldest)
  }
}

export function PluginFencedBlock({ language, source, showCode }: LiveFencedBlockProps) {
  const drawer = pluginBlockDrawers.get(language)
  const kept = drawer === undefined ? undefined : remembered(drawer).get(source)
  const [answer, setAnswer] = useState<{
    drawer: BlockDrawer
    source: string
    tree: WireUiNode
  } | null>(null)
  const giveUp = useRef(showCode)
  useLayoutEffect(() => {
    giveUp.current = showCode
  })

  useEffect(() => {
    if (drawer === undefined) {
      giveUp.current(text.blocks.failed(language))
      return
    }
    if (remembered(drawer).has(source)) return
    let alive = true
    drawer.draw(source).then(
      (tree) => {
        remember(drawer, source, tree)
        if (alive) setAnswer({ drawer, source, tree })
      },
      (error: unknown) => {
        if (!alive) return
        const late = error instanceof PluginCallError && error.code === 'timeout'
        giveUp.current(late ? text.blocks.late(drawer.name) : text.blocks.failed(drawer.name))
      },
    )
    return () => {
      alive = false
    }
  }, [drawer, language, source])

  if (drawer === undefined) return null
  const tree = kept ?? (answer?.drawer === drawer && answer.source === source ? answer.tree : null)
  return (
    <div
      className="plg-block"
      role="group"
      aria-label={text.blocks.frame(drawer.name)}
      aria-busy={tree === null ? true : undefined}
    >
      <p className="plg-block-tag">
        <Puzzle aria-hidden="true" />
        <span>{text.panel.tag}</span>
        <span className="plg-block-name">{drawer.name}</span>
      </p>
      {tree === null ? (
        <p className="plg-block-drawing">{text.blocks.drawing}</p>
      ) : (
        <PanelTree tree={tree} notesRead={drawer.notesRead} headingOffset={2} />
      )}
    </div>
  )
}
