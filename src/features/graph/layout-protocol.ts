// What the page and the layout worker say to each other. Positions travel as x, y pairs in a
// Float32Array, transferred (never copied) from the worker.

export type LayoutRequest =
  /**
   * A new layout (`run` numbers it: frames of an older one are dropped): `initial` holds the
   * positions kept (NaN for a note without one). `alpha` is the heat to start with (0: draw what
   * was kept as it is). `live`: send a frame as it moves; otherwise only the settled picture.
   */
  | {
      type: 'start'
      run: number
      n: number
      edges: Uint32Array
      initial: Float32Array | null
      alpha: number
      live: boolean
      seed: number
    }
  /** The physics on (moves, answers drags with its neighbours) or off (only the end is sent). */
  | { type: 'live'; live: boolean }
  /** A note dragged to x, y: held there; with the physics on, the others follow. */
  | { type: 'pin'; index: number; x: number; y: number }
  /** The drag ended: the note is let go (with the physics off, it stays where it was put). */
  | { type: 'unpin'; index: number }
  | { type: 'stop' }

export interface LayoutFrame {
  type: 'frame'
  run: number
  xy: Float32Array
  /** The layout settled (or was stopped): nothing moves until the next request. */
  done: boolean
}
