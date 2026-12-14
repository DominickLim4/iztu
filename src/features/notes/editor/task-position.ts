import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { parseTasks, trailingTaskFields } from '@/vault'

/**
 * Where the caret goes to stand on the task written at body line `line`: the end of the task's
 * words, before the date, priority or done date written after them (' @due(…) @priority(…)'), so
 * that what is typed there goes to the words and never glues to a field, which would stop it being
 * read; the end of the line when it does not end with fields. The index knows a task by its line
 * in the body and the editor's document has no lines, so the task is found by its place among the
 * note's tasks (the n-th task of the body is the n-th task item of the document). Null when that
 * line holds no task or the two counts disagree.
 */
export function taskPosition(doc: ProseMirrorNode, body: string, line: number): number | null {
  const tasks = parseTasks(body)
  const ordinal = tasks.findIndex((task) => task.line === line)
  if (ordinal === -1) return null
  let count = 0
  let items = 0
  doc.descendants((node) => {
    if (node.type.name === 'taskItem') items++
    return true
  })
  if (items !== tasks.length) return null
  const fields = trailingTaskFields(tasks[ordinal]?.raw ?? '')
  let at: number | null = null
  doc.descendants((node, pos) => {
    if (at !== null) return false
    if (node.type.name !== 'taskItem') return true
    if (count++ !== ordinal) return true
    const first = node.firstChild
    if (first?.isTextblock !== true) {
      at = pos + 1
      return false
    }
    const end = pos + 1 + first.nodeSize - 1
    at = end - shownFieldsLength(first, fields)
    return false
  })
  return at
}

/**
 * How much of the end of the task's paragraph is `fields`, as plain text in its last text node
 * (fields are plain text in the file, so they show as written); 0 when the paragraph does not end
 * that way, and the caret stays at its end.
 */
function shownFieldsLength(paragraph: ProseMirrorNode, fields: string): number {
  if (fields === '') return 0
  const last = paragraph.lastChild
  if (last?.isText !== true || last.marks.length > 0) return 0
  return (last.text ?? '').endsWith(fields) ? fields.length : 0
}
