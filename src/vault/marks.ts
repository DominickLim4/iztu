// Highlighter marks on a lesson's text live in the event log (a `mark` event and its `mark-change`
// events), never in the lesson. The Cursos area that made and drew them went on 2026-12-19; the
// log still reads the marks already written, with these bounds. TextRange is the span
// of text the index and the palette use for matches.

/** Bounds on a highlighter mark of a lesson (the log checks them on every line). */
export const MARK_LIMITS = {
  /** The passage marked, in characters of the lesson's text as read. */
  quote: 3000,
  /** The text kept before and after it, to find it again. */
  context: 32,
  /** A comment, plain text. */
  comment: 2000,
} as const

export interface TextRange {
  start: number
  end: number
}
