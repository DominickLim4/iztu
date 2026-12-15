import { Waypoints } from 'lucide-react'
import { placeHref, usePane, type NoteToolProps } from '@/kernel'
import { Tooltip } from '@/ui'
import { localGraphPlace } from './places'
import { graphStrings as text } from './strings'
import './note-button.css'

// The button in every note's header that shows the note's graph beside it (its neighbours and
// theirs), in the panes' "open beside": in the same pane when there is no room for two.

export function NoteGraphButton({ path }: NoteToolProps) {
  const pane = usePane()
  const place = localGraphPlace(path)
  return (
    <Tooltip content={text.noteGraph}>
      <a
        className="graph-note-button"
        href={placeHref(place)}
        aria-label={text.noteGraph}
        onClick={(event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          pane.go(place, pane.room ? { beside: true } : {})
        }}
      >
        <Waypoints aria-hidden="true" />
      </a>
    </Tooltip>
  )
}
