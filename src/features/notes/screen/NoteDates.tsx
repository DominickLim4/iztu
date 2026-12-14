import { useState } from 'react'
import { useToday } from '@/session'
import { createdLine, editedLine, type NoteCreated } from '@/features/notes/note-dates'

/**
 * The line under a note's title: when it was last edited ('Editada hoje às 14:32'), small and
 * quiet. When the note was created shows beside it on hover and on keyboard focus (the line is a
 * tab stop then), and is always in the text a screen reader reads; Escape puts it away until the
 * pointer or the focus leaves. The line is always there, with a blank while the dates are not
 * known, so nothing under it moves when they arrive.
 */
export function NoteDates({
  mtime,
  created,
}: {
  /** The time of the file as last read or written; null while it is not known. */
  mtime: number | null
  created: NoteCreated | null
}) {
  // A new day turns 'hoje' into 'ontem' without waiting for a save.
  useToday()
  const [dismissed, setDismissed] = useState(false)
  const edited = mtime === null ? null : editedLine(mtime)
  const detail = edited === null || created === null ? null : createdLine(created)
  return (
    <p
      className="note-dates"
      tabIndex={detail === null ? undefined : 0}
      data-dismissed={dismissed || undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && detail !== null && !dismissed) {
          event.stopPropagation()
          setDismissed(true)
        }
      }}
      onBlur={() => {
        setDismissed(false)
      }}
      onMouseLeave={() => {
        setDismissed(false)
      }}
    >
      {edited === null || mtime === null ? (
        ' '
      ) : (
        <time dateTime={new Date(mtime).toISOString()}>{edited}</time>
      )}
      {detail === null ? null : (
        <span className="note-dates-created">
          <span className="ui-visually-hidden">. </span>
          {detail}
        </span>
      )}
    </p>
  )
}
