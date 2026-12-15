import { FileText } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Dialog, DialogContent, Kbd } from '@/ui'
import { notesStrings } from '@/features/notes/strings'
import type { LinkSuggestion } from '@/features/notes/workspace/link-directory'

const text = notesStrings.editor.picker

export interface NotePickerProps {
  open: boolean
  /** Counts the openings: each one starts afresh, even while the last one fades out. */
  opening: number
  /** The selected words that become the link; they stay written as they are. */
  words: string
  /** A note whose title is the words already ("Criar nota" found it): offered first, and why. */
  existing: LinkSuggestion | null
  /** What the search starts with. */
  initialQuery: string
  /** Notes for a query, by title; the most recently changed for an empty one. */
  suggest: (query: string) => LinkSuggestion[]
  /** Resolves once the vault's notes are known. */
  whenLoaded: () => Promise<void>
  onChoose: (note: LinkSuggestion) => void
  /** Closed without a choice (Escape, a click outside). */
  onCancel: () => void
  /** Where the keys go once the picker is gone: the caller's, never the bar's hidden button. */
  onCloseAutoFocus: (event: Event) => void
}

/**
 * "Ligar a uma nota…": a search over the notes by title, the list of the `[[` suggestion in a
 * dialog. The field is a combobox whose list follows the arrows; Enter or a click links the words
 * to the note, Escape goes back to the text. Below, the link as it will read: the words, and the
 * note they will open.
 */
export function NotePicker(props: NotePickerProps) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open) props.onCancel()
      }}
    >
      <PickerContent key={props.opening} {...props} />
    </Dialog>
  )
}

function PickerContent({
  words,
  existing,
  initialQuery,
  suggest,
  whenLoaded,
  onChoose,
  onCloseAutoFocus,
}: NotePickerProps) {
  const [query, setQuery] = useState(initialQuery)
  const [loaded, setLoaded] = useState(false)
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const listId = `${id}-list`
  const optionId = (index: number) => `${id}-option-${String(index)}`

  useEffect(() => {
    let alive = true
    void whenLoaded().then(() => {
      if (alive) setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [whenLoaded])

  const found = loaded ? suggest(query) : []
  const options =
    existing !== null && query === initialQuery && !found.some((n) => n.path === existing.path)
      ? [existing, ...found]
      : found
  const current = Math.min(active, Math.max(0, options.length - 1))
  const chosen = options[current]

  // The active option stays in sight when the arrows move past the list's edge.
  useEffect(() => {
    const box = list.current
    const option = box?.querySelector<HTMLElement>(`#${CSS.escape(optionId(current))}`)
    if (!box || !option) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  })

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return
    const count = options.length
    if (event.key === 'ArrowDown' && count > 0) {
      event.preventDefault()
      setActive((current + 1) % count)
    } else if (event.key === 'ArrowUp' && count > 0) {
      event.preventDefault()
      setActive((current - 1 + count) % count)
    } else if (event.key === 'Enter' && chosen !== undefined) {
      event.preventDefault()
      onChoose(chosen)
    }
  }

  const empty = loaded ? text.empty(query.trim()) : text.loading

  return (
    <DialogContent
      title={text.title}
      hideTitle
      variant="palette"
      className="note-picker"
      description={existing === null ? text.what(words) : text.exists(existing.title)}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <input
        className="note-picker-input"
        role="combobox"
        aria-label={text.search}
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={chosen === undefined ? undefined : optionId(current)}
        placeholder={text.search}
        value={query}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          setQuery(event.currentTarget.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      <div
        ref={list}
        className="note-picker-list"
        role="listbox"
        id={listId}
        aria-label={text.results}
      >
        {options.length === 0 ? (
          <p className="note-suggest-empty" role="status">
            {empty}
          </p>
        ) : (
          options.map((note, index) => (
            <div
              key={note.path}
              id={optionId(index)}
              role="option"
              aria-selected={index === current}
              className="note-suggest-option"
              onMouseDown={(event) => {
                // The keys stay in the search.
                event.preventDefault()
              }}
              // A list that moves under a still pointer (typing) must not change the choice:
              // only a real move does (Firefox sends mouseenter for rows that slide under it).
              onMouseMove={() => {
                if (index !== current) setActive(index)
              }}
              onClick={() => {
                onChoose(note)
              }}
            >
              <span className="note-suggest-icon" aria-hidden="true">
                <FileText />
              </span>
              <span className="note-suggest-text">
                <span className="note-suggest-title">{note.title}</span>
                <span className="note-suggest-hint">
                  {note.folder === '' ? text.root : note.folder}
                </span>
              </span>
            </div>
          ))
        )}
      </div>
      <footer className="note-picker-foot">
        {/* The link as it will read; the list already says which note is chosen. */}
        <p className="note-picker-preview" aria-hidden="true">
          <span
            className="note-wikilink"
            data-state={chosen === undefined ? 'unresolved' : 'resolved'}
          >
            {words}
          </span>
          {chosen === undefined ? null : (
            <>
              <span className="note-picker-opens">{text.opens}</span>
              <span className="note-picker-target">{chosen.title}</span>
            </>
          )}
        </p>
        <p className="note-picker-keys" aria-hidden="true">
          <Kbd>Enter</Kbd> {text.choose} <Kbd>Esc</Kbd> {text.back}
        </p>
      </footer>
    </DialogContent>
  )
}
