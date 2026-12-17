// The limits a running plugin lives under. A plugin is code the person installed but did not
// necessarily write: whatever it sends is bounded in rate, size and time, and a plugin that stops
// answering is stopped. This file is also bundled into the plugin's frame and worker: no imports.

export const PLUGIN_LIMITS = {
  /** Calls a plugin may make at once before it has to wait (the bucket's capacity). */
  burst: 100,
  /** Calls per second the bucket refills. */
  perSecond: 20,
  /** A call the app does not answer in this time is answered with a timeout. */
  callDeadlineMs: 10_000,
  /** Largest message either way, in bytes of its JSON text. */
  maxMessageBytes: 1024 * 1024,
  /** How often the plugin's worker says it is alive. */
  heartbeatMs: 5000,
  /**
   * Silence from the worker after which it is stopped: a beat was missed (a little more than two
   * beats, so that a late timer is not taken for a hung worker). Counted in time the page ran.
   */
  silenceMs: 12_000,
  /** A frame that has not connected in this time (time the page ran) is given up. */
  connectMs: 30_000,
  /** Calls refused for the rate in a row after which the plugin is stopped for flooding. */
  maxRefusedInARow: 200,
  /** Commands one plugin may register. */
  maxCommands: 50,
  /** Interface tree: nodes, bytes of its JSON text, and depth. */
  maxTreeNodes: 2000,
  maxTreeBytes: 256 * 1024,
  maxTreeDepth: 32,
  /**
   * A fenced block the plugin draws in a note: past this time without its answer, the block shows
   * its code. Short: the note is open and waiting.
   */
  renderDeadlineMs: 3000,
  /** Blocks of one plugin being drawn at once; past it, a block shows its code. */
  maxRendersInFlight: 64,
} as const

/** Calls allowed at once up to `capacity`, refilled at `perSecond`. */
export class TokenBucket {
  private tokens: number
  private last: number

  constructor(
    private readonly capacity: number,
    private readonly perSecond: number,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.tokens = capacity
    this.last = now()
  }

  take(): boolean {
    const now = this.now()
    const elapsed = Math.max(0, now - this.last)
    this.last = Math.max(this.last, now)
    this.tokens = Math.min(this.capacity, this.tokens + (elapsed * this.perSecond) / 1000)
    if (this.tokens < 1) return false
    this.tokens -= 1
    return true
  }
}

const encoder = new TextEncoder()

/** Bytes of `text` in UTF-8. */
export function utf8Length(text: string): number {
  return encoder.encode(text).byteLength
}

/**
 * Whether `text` fits in `maxBytes` of UTF-8. A text with more UTF-16 units than that cannot (each
 * unit is at least one byte) and is refused without being encoded.
 */
export function fitsBytes(text: string, maxBytes: number): boolean {
  return text.length <= maxBytes && utf8Length(text) <= maxBytes
}
