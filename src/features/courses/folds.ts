import type { LeanFold } from '@/kernel'

// The course's topics as Tela enxuta folds them (the kernel's `leanFoldSlot`, key 'topics'): the
// course screen's preferences on this device, fed by the provider while a vault is open. The
// memory of Tela enxuta keeps them under the name it always had ('topicsCollapsed'). Light: the
// module's definition holds it.

/** What the course screen keeps on the device about its topics, as the fold reads it. */
interface TopicsSource {
  getSnapshot(): { collapsed: boolean } | null
  setCollapsed(collapsed: boolean): Promise<void>
}

let topics: TopicsSource | null = null

/** The course's topics: unknown (null) while no provider feeds them. */
export const topicsFold: LeanFold = {
  folded: () => topics?.getSnapshot()?.collapsed ?? null,
  fold: (folded) => {
    void topics?.setCollapsed(folded)
  },
}

/** Feeds the course's topics from `source` until the returned function is called. */
export function provideTopics(source: TopicsSource): () => void {
  topics = source
  return () => {
    if (topics === source) topics = null
  }
}
