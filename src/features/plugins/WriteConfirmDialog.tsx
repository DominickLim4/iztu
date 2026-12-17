import { ConfirmDialog } from '@/ui'
import type { WriteQuestionView } from './runtime'
import './plugins.css'
import { pluginStrings as text } from './strings'

// The question when a plugin wants to create or change more notes than its cap allows in one go
// (plan decision 12): who asks, how many it already wrote, the note it wants next. "Não permitir"
// has the keyboard first, and Escape answers the same: nothing more is written unless the person
// chooses to allow it. Each question is a new dialog (its key), so the next one is read afresh.

export function WriteConfirmDialog({
  question,
  onAnswer,
}: {
  question: WriteQuestionView | null
  onAnswer: (yes: boolean) => void
}) {
  if (question === null) return null
  const words = text.write
  return (
    <ConfirmDialog
      key={question.key}
      open
      onOpenChange={(open) => {
        if (!open) onAnswer(false)
      }}
      title={words.title(question.plugin)}
      description={<p>{words.lead(question.plugin, question.written, question.command)}</p>}
      confirmLabel={words.confirm(question.more)}
      cancelLabel={words.cancel}
      tone="primary"
      onConfirm={() => {
        onAnswer(true)
      }}
    >
      <div className="plg-write">
        <dl className="plg-write-next">
          <dt>{words.nextLabel}</dt>
          <dd>{question.next}</dd>
        </dl>
        <p className="plg-write-fine">{words.allow(question.more)}</p>
        <p className="plg-write-fine">{words.refuse}</p>
      </div>
    </ConfirmDialog>
  )
}
