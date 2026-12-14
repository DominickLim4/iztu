import { getSchema } from '@tiptap/core'
import { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '@/features/notes/markdown/codec'
import { noteSchemaExtensions } from '@/features/notes/markdown/extensions'
import { parseTasks } from '@/vault'
import { taskPosition } from './task-position'

const schema = getSchema(noteSchemaExtensions())
const docOf = (body: string) => ProseMirrorNode.fromJSON(schema, parseMarkdown(body))

/** The body as it would be after typing `typed` at the caret taskPosition gives for `line`. */
function typedAt(body: string, line: number, typed: string): string {
  const doc = docOf(body)
  const at = taskPosition(doc, body, line)
  if (at === null) throw new Error('no position')
  const item = doc.resolve(at).parent
  const before = doc.textBetween(doc.resolve(at).start(), at)
  const after = doc.textBetween(at, doc.resolve(at).end())
  return `${item.type.name}:${before}${typed}${after}`
}

describe('taskPosition', () => {
  it('puts the caret after the task’s words, before the date and priority written after them', () => {
    // A task opened from a list: typing there must not glue text to '@due(…)', which would stop
    // the date being read (the task then left Hoje without a date).
    const body = '- [ ] estudar heaps @due(2026-12-13) @priority(high)\n'
    expect(typedAt(body, 0, ' agora')).toBe(
      'paragraph:estudar heaps agora @due(2026-12-13) @priority(high)',
    )
    const typed = '- [ ] estudar heaps agora @due(2026-12-13) @priority(high)\n'
    expect(parseTasks(typed)[0]).toMatchObject({ due: '2026-12-13', priority: 'high' })
  })

  it('keeps a done date after the caret too', () => {
    const body = '- [x] feito @due(2026-12-12) @done(2026-12-13)\n'
    expect(typedAt(body, 0, '!')).toBe('paragraph:feito! @due(2026-12-12) @done(2026-12-13)')
  })

  it('goes to the end of the line when no field the app reads ends it', () => {
    expect(typedAt('- [ ] só texto\n', 0, '!')).toBe('paragraph:só texto!')
    // A field in the middle is text the person wrote around: the end of the line stays the place.
    expect(typedAt('- [ ] ler @due(2026-12-13) depois\n', 0, '!')).toBe(
      'paragraph:ler @due(2026-12-13) depois!',
    )
    // What the app does not read as a field is the task's own text.
    expect(typedAt('- [ ] ler @due(amanhã)\n', 0, '!')).toBe('paragraph:ler @due(amanhã)!')
  })

  it('leaves the caret at the end of a task made only of fields: there are no words to add to', () => {
    expect(typedAt('- [ ] @due(2026-12-13)\n', 0, ' x')).toBe('paragraph:@due(2026-12-13) x')
  })

  it('finds the n-th task among several, nested ones too', () => {
    const body = [
      '- [ ] primeira @due(2026-12-13)',
      '  - [ ] dentro @priority(low)',
      '- [ ] terceira',
      '',
    ].join('\n')
    expect(typedAt(body, 1, '!')).toBe('paragraph:dentro! @priority(low)')
    expect(typedAt(body, 2, '!')).toBe('paragraph:terceira!')
  })
})
