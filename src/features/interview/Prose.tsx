import { InlineMarkdown } from '@/ui'

// A statement as paragraphs: blank lines part them, a fenced block (```) is shown as code, and
// inline Markdown (code, bold, links) works inside a paragraph. Enough for the bank's statements
// and for a problem.md of the vault, without bringing the notes' Markdown to the training.

type Block = { kind: 'text'; text: string } | { kind: 'code'; text: string }

export function proseBlocks(source: string): Block[] {
  const blocks: Block[] = []
  const lines = source.replace(/\r\n?/gu, '\n').split('\n')
  let text: string[] = []
  const flush = () => {
    const joined = text.join(' ').trim()
    if (joined !== '') blocks.push({ kind: 'text', text: joined })
    text = []
  }
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at] ?? ''
    if (/^\s*```/u.test(line)) {
      flush()
      const code: string[] = []
      for (at++; at < lines.length && !/^\s*```/u.test(lines[at] ?? ''); at++) {
        code.push(lines[at] ?? '')
      }
      blocks.push({ kind: 'code', text: code.join('\n') })
      continue
    }
    if (line.trim() === '') flush()
    else text.push(line.replace(/^#+\s+/u, ''))
  }
  flush()
  return blocks
}

export function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <div className={['iv-prose', className].filter(Boolean).join(' ')}>
      {proseBlocks(text).map((block, index) =>
        block.kind === 'code' ? (
          <pre key={index} className="iv-code">
            <code>{block.text}</code>
          </pre>
        ) : (
          <p key={index}>
            <InlineMarkdown text={block.text} />
          </p>
        ),
      )}
    </div>
  )
}
