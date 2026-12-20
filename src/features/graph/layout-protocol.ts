// What the page and the layout worker say to each other. Positions travel as x, y, z triples in a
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
  /** The physics on (the picture moves as it settles) or off (only the end is sent). */
  | { type: 'live'; live: boolean }
  | { type: 'stop' }

export interface LayoutFrame {
  type: 'frame'
  run: number
  /** x, y, z of each note. */
  xyz: Float32Array
  /** The layout settled (or was stopped): nothing moves until the next request. */
  done: boolean
}
