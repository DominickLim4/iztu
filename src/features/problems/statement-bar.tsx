import { ArrowLeft } from 'lucide-react'
import type { MouseEvent } from 'react'
import { placeHref, usePane, type NoteAccessoryProps, type Place } from '@/kernel'
import { problemsLabels as text } from './labels'
import './statement-bar.css'

// What Problemas puts above a problem's statement in the notes (the slot of note accessories, key
// 'problem'): the way back to the problem's workspace, drawn at once. Light: the module's
// definition holds it.

/** On a problem's statement: to its workspace (to the pane that shows it, when one does). */
export function StatementBar({ path, placement }: NoteAccessoryProps) {
  const pane = usePane()
  if (placement !== 'top') return null
  // What Problemas shows of the statement: its workspace.
  const workspace: Place = { name: 'item', path }
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (pane.focusOther(workspace)) event.preventDefault()
  }
  return (
    <nav className="prb-file-bar" aria-label={text.statement}>
      <span className="prb-file-bar-kind">{text.statement}</span>
      <a className="prb-file-bar-link" href={placeHref(workspace)} onClick={onClick}>
        <ArrowLeft aria-hidden="true" />
        {text.openWorkspace}
      </a>
    </nav>
  )
}
