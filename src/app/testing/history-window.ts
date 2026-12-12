// WebKit's count of history.pushState/replaceState calls (see history-budget.ts): a window starts
// at the first write more than HISTORY_SPAN_MS after the last one started, and holds 100 writes.

export const HISTORY_SPAN_MS = 10_000

/** A little past the end of the window, so the next write surely starts a new one. */
const MARGIN_MS = 100

export interface HistoryWindow {
  start: number
  count: number
}

export function newHistoryWindow(): HistoryWindow {
  return { start: -Infinity, count: 0 }
}

/** Counts a write made at `now` (a write the browser took). */
export function recordWrite(window: HistoryWindow, now: number): void {
  if (now - window.start > HISTORY_SPAN_MS) {
    window.start = now
    window.count = 0
  }
  window.count++
}

/** How long to wait at `now` so the next writes start a new window: 0 while fewer than `threshold`. */
export function waitBefore(window: HistoryWindow, now: number, threshold: number): number {
  if (now - window.start > HISTORY_SPAN_MS || window.count < threshold) return 0
  return window.start + HISTORY_SPAN_MS - now + MARGIN_MS
}
