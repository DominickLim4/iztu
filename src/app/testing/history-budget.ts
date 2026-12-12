import { beforeEach } from 'vitest'
import { server } from 'vitest/browser'
import {
  HISTORY_SPAN_MS,
  newHistoryWindow,
  recordWrite,
  waitBefore,
  type HistoryWindow,
} from './history-window'

// WebKit refuses a page a 101st history.pushState/replaceState within 10 s (SecurityError), and
// counts them for the whole page: every test file's iframe Vitest opens on it, removed or not,
// shares the 100 (measured 2026-12-12). The app writes about one per navigation (a file up to 74,
// a test up to 28), so two heavy files in a row on one page reached the limit and the app's next
// write threw. Here the writes are only counted, on the page; a test that would start with 70 or
// more of the window spent waits for the next one. Other browsers have no such limit: nothing runs.

const SHARED = '__studyDomHistoryWindow'
const THRESHOLD = 70

if (server.browser === 'webkit') {
  const page = (window.top ?? window) as unknown as Record<string, HistoryWindow>
  const shared = (page[SHARED] ??= newHistoryWindow())
  for (const method of ['pushState', 'replaceState'] as const) {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called below with its own `this`
    const write = History.prototype[method]
    History.prototype[method] = function (
      this: History,
      ...args: Parameters<History[typeof method]>
    ) {
      Reflect.apply(write, this, args)
      recordWrite(shared, Date.now())
    }
  }
  beforeEach(async () => {
    const wait = waitBefore(shared, Date.now(), THRESHOLD)
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  }, HISTORY_SPAN_MS + 5_000)
}
