import { ForceLayout } from './force'
import type { LayoutFrame, LayoutRequest } from './layout-protocol'

// The layout worker's work, apart from the worker itself so tests can drive it with a fake clock:
// it keeps one layout, steps it in slices short enough to answer the page between them, and
// sends frames (each slice while live, only the settled picture otherwise).

/** How long a slice of steps may take before the engine lets messages in. */
const SLICE_MS = 12
/** The heat a drag or turning the physics on gives a settled layout. */
const REHEAT = 0.3

export interface EngineHost {
  post(frame: LayoutFrame, transfer: Transferable[]): void
  /** Runs `work` soon, after pending messages. */
  later(work: () => void): void
  now(): number
}

export function createLayoutEngine(host: EngineHost) {
  let layout: ForceLayout | null = null
  let run = -1
  let live = false
  let scheduled = false
  let dragging = -1

  const send = (done: boolean) => {
    if (layout === null) return
    const xy = layout.positions()
    host.post({ type: 'frame', run, xy, done }, [xy.buffer])
  }

  const step = () => {
    scheduled = false
    if (layout === null) return
    const started = host.now()
    while (!layout.stable && host.now() - started < SLICE_MS) layout.tick()
    // While a note is held, the others keep moving around it.
    if (layout.stable && dragging !== -1 && live) layout.reheat(0.05)
    if (layout.stable) {
      send(true)
      return
    }
    if (live) send(false)
    schedule()
  }

  const schedule = () => {
    if (scheduled) return
    scheduled = true
    host.later(step)
  }

  return {
    handle(request: LayoutRequest): void {
      switch (request.type) {
        case 'start':
          run = request.run
          live = request.live
          dragging = -1
          layout = new ForceLayout(request.n, request.edges, {
            seed: request.seed,
            alpha: request.alpha,
            ...(request.initial === null ? {} : { initial: request.initial }),
          })
          // Nothing to settle (alpha 0, or no note): the picture as it is, at once.
          if (layout.stable || request.n === 0) send(true)
          else schedule()
          return
        case 'live':
          live = request.live
          if (layout === null) return
          if (live) {
            layout.reheat(REHEAT)
            schedule()
          }
          return
        case 'pin':
          if (layout === null) return
          dragging = request.index
          layout.pin(request.index, request.x, request.y)
          if (live) {
            layout.reheat(REHEAT)
            schedule()
          }
          return
        case 'unpin':
          if (layout === null) return
          if (dragging === request.index) dragging = -1
          // With the physics on, the note goes back to the forces; off, nothing steps, so it stays
          // where it was put, and the page gets the picture to keep.
          layout.unpin(request.index)
          if (!live) send(true)
          return
        case 'stop':
          layout = null
          scheduled = false
          return
      }
    },
  }
}
