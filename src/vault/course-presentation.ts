import { readOutline } from './course-format'

// What is still read from a course.md beyond its frontmatter and outline: the presentation (the
// text before the outline, for the index and the MCP server's list of courses) and the alias a
// link to a lesson gets. Editing a course's structure went with the Cursos area (2026-12-19).

export const COURSE_DESCRIPTION_MAX = 2000

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim()
}

/** A title as a link's alias holds it: one line, no '[', ']' or '|'. */
export function lessonAlias(title: string): string {
  return oneLine(title.replace(/[[\]|]/gu, ' '))
}

const SPECIAL_LINE =
  /^ {0,3}(?:#|>|<|\||`{3,}|~{3,}|(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)|(?:[-*_][ \t]*){3,}$|=+[ \t]*$)/u

/** A body's lines without their line breaks, and a byte order mark at its start left out. */
function linesOf(body: string): string[] {
  const text = body.startsWith('\uFEFF') ? body.slice(1) : body
  return text.split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line))
}

/**
 * The presentation of a course: the text of its body before the outline, as plain text on one
 * line (headings' marks and HTML comments left out), and whether it is one plain paragraph.
 */
export function coursePresentation(body: string): { text: string; editable: boolean } {
  const lines = linesOf(body)
  const outline = readOutline(lines.join('\n'))
  const lastEmpty = lines.at(-1) === ''
  let end = Math.min(
    lastEmpty ? lines.length - 1 : lines.length,
    ...outline.moduleLines,
    ...outline.lessons.map((entry) => entry.line),
    ...outline.repeated.map((entry) => entry.line),
  )
  let start = 0
  const isBlank = (index: number) => lines[index]?.trim() === ''
  while (start < end && isBlank(start)) start++
  while (end > start && isBlank(end - 1)) end--
  const shown = lines.slice(start, end)
  const editable = shown.every((line) => line.trim() !== '' && !SPECIAL_LINE.test(line))
  const text = oneLine(
    shown
      .join('\n')
      .replace(/<!--[\s\S]*?-->/gu, ' ')
      .replace(/^ {0,3}#+[ \t]+/gmu, ''),
  )
  return { text: text.slice(0, COURSE_DESCRIPTION_MAX), editable }
}
