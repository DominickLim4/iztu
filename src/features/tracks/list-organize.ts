import {
  progressState,
  type IndexedRoadmapNode,
  type IndexedTrack,
  type ListEntry,
  type Opened,
} from '@/vault'

// The Roadmaps list's own part of organising (see vault/list-view for the search, filter and
// order): when a roadmap was last touched, where it stands and its next block in words.

/** The next block of a roadmap, in words: its title and, for a topic, the main block above it. */
export interface RoadmapStep {
  key: string
  title: string
  main?: string
}

export interface RoadmapEntry extends ListEntry {
  track: IndexedTrack
  step: RoadmapStep | null
}

/** The main block a block hangs from (itself for a main block); null when it cannot be found. */
function mainOf(nodes: readonly IndexedRoadmapNode[], start: IndexedRoadmapNode) {
  const byKey = new Map(nodes.map((one) => [one.key, one]))
  let at: IndexedRoadmapNode | undefined = start
  for (let depth = 0; at !== undefined && at.kind !== 'main' && depth < nodes.length; depth++) {
    at = at.parent === undefined ? undefined : byKey.get(at.parent)
  }
  return at ?? null
}

function stepOf(track: IndexedTrack): RoadmapStep | null {
  const key = track.roadmap.next
  const next = key === null ? undefined : track.nodes.find((one) => one.key === key)
  if (next === undefined) return null
  const step: RoadmapStep = { key: next.key, title: next.title }
  const main = mainOf(track.nodes, next)
  if (main !== null && main !== next) step.main = main.title
  return step
}

/** A roadmap as the list shows it; `opened` is what this device remembers of opening it. */
export function roadmapEntry(track: IndexedTrack, opened?: Opened): RoadmapEntry {
  const marked = track.markedAt ?? ''
  const at = opened?.at ?? ''
  const touchedAt = marked > at ? marked : at
  const { done, doing, total } = track.roadmap
  const state = progressState(done, total, touchedAt)
  return {
    track,
    title: track.title,
    words: track.category === undefined ? [track.title] : [track.title, track.category],
    touchedAt,
    state: state === 'new' && doing > 0 ? 'doing' : state,
    share: total > 0 ? Math.min(1, done / total) : 0,
    step: stepOf(track),
  }
}
