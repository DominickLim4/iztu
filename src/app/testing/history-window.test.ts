import { describe, expect, it } from 'vitest'
import { HISTORY_SPAN_MS, newHistoryWindow, recordWrite, waitBefore } from './history-window'

// WebKit's count of history writes: a window starts at the first write more than 10 s after the
// last window started, and holds 100. The browser tests wait for a new window before a test when
// the current one is well spent, so a test never meets the limit.

describe('the window of history writes', () => {
  it('counts the writes of one window, and starts a new one more than 10 s after it began', () => {
    const window = newHistoryWindow()
    recordWrite(window, 1_000)
    recordWrite(window, 5_000)
    recordWrite(window, 1_000 + HISTORY_SPAN_MS)
    expect(window).toEqual({ start: 1_000, count: 3 })
    recordWrite(window, 1_001 + HISTORY_SPAN_MS)
    expect(window).toEqual({ start: 1_001 + HISTORY_SPAN_MS, count: 1 })
  })

  it('asks for no wait below the threshold, nor once the window is over', () => {
    const window = newHistoryWindow()
    expect(waitBefore(window, 0, 70)).toBe(0)
    for (let i = 0; i < 69; i++) recordWrite(window, 2_000 + i)
    expect(waitBefore(window, 3_000, 70)).toBe(0)
    recordWrite(window, 3_000)
    expect(waitBefore(window, 2_001 + HISTORY_SPAN_MS, 70)).toBe(0)
  })

  it('at the threshold, waits until a write would start a new window', () => {
    const window = newHistoryWindow()
    for (let i = 0; i < 70; i++) recordWrite(window, 2_000 + i)
    const wait = waitBefore(window, 4_000, 70)
    expect(4_000 + wait - window.start).toBeGreaterThan(HISTORY_SPAN_MS)
    expect(wait).toBeLessThanOrEqual(HISTORY_SPAN_MS - 2_000 + 100)
  })
})
