import { X } from 'lucide-react'
import { forwardRef, type KeyboardEvent, type RefObject } from 'react'
import { Button, IconButton } from '@/ui'
import { GRAPH_KIND } from '@/vault/contrib/graph-queries'
import { folderOf } from './card-text'
import { neighbours, type GraphModel } from './model'
import { TONE, toneOf } from './palette'
import { graphStrings as text } from './strings'

// The card of the note chosen on the drawing: dark, beside the note (docked at the bottom on a
// narrow canvas). Its kind in its colour and its number of links, its name, the first words of the
// note, where it is and when it changed, the notes it links to (each one chooses that note), its
// tags, its path, and the button that opens it. It is the page's, not the canvas's: it reads, it
// takes the keyboard after the drawing (Tab), and Esc closes it.

/** What the card says of a note beyond the graph: read when the note is chosen. */
export interface NodeDetails {
  tags: string[]
  /** When it last changed (ms), or null when the index does not know. */
  updated: number | null
  /** Its first words, or '' when it cannot be read cheaply. */
  excerpt: string
}

const SHOWN_NEIGHBOURS = 6

export interface NodeCardProps {
  model: GraphModel
  node: number
  details: NodeDetails | null
  headingRef: RefObject<HTMLHeadingElement | null>
  open: () => void
  close: () => void
  pick: (node: number) => void
}

function kindName(model: GraphModel, node: number): string {
  const kind = model.kinds[node]
  if (kind === GRAPH_KIND.roadmap) return text.kindRoadmap
  if (kind === GRAPH_KIND.course) {
    return /(^|\/)course\.md$/iu.test(model.paths[node] ?? '') ? text.kindCourse : text.kindLesson
  }
  return text.kindNote
}

const TONE_NAME: Record<number, string> = {
  [TONE.note]: 'note',
  [TONE.course]: 'course',
  [TONE.roadmap]: 'roadmap',
  [TONE.center]: 'center',
}

export const NodeCard = forwardRef<HTMLElement, NodeCardProps>(function NodeCard(
  { model, node, details, headingRef, open, close, pick },
  ref,
) {
  const label = model.labels[node] ?? ''
  const path = model.paths[node] ?? ''
  const folder = folderOf(path)
  const near = [...neighbours(model, node)]
  const tone = TONE_NAME[toneOf(model.kinds, model.center, node)] ?? 'note'
  const headingId = `gr-card-${String(node)}`

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  return (
    <section
      ref={ref}
      className="gr-card"
      data-tone={tone}
      aria-labelledby={headingId}
      onKeyDown={onKeyDown}
    >
      <div className="gr-card-top">
        <span className="gr-card-kind">{kindName(model, node)}</span>
        <span className="gr-card-links">{text.cardLinks(model.degree[node] ?? 0)}</span>
        <IconButton className="gr-card-close" label={text.cardClose} icon={<X />} onClick={close} />
      </div>
      <h2 className="gr-card-title" id={headingId} ref={headingRef} tabIndex={-1}>
        {label}
      </h2>
      {details !== null && details.excerpt !== '' ? (
        <p className="gr-card-text">{details.excerpt}</p>
      ) : null}
      <dl className="gr-card-fields">
        <div>
          <dt>{text.cardFolder}</dt>
          <dd>{folder === '' ? text.cardRoot : folder}</dd>
        </div>
        {details?.updated != null ? (
          <div>
            <dt>{text.cardUpdated}</dt>
            <dd>{text.updatedOn(details.updated)}</dd>
          </div>
        ) : null}
      </dl>
      {near.length === 0 ? null : (
        <ul className="gr-card-pills" aria-label={text.cardLinked}>
          {near.slice(0, SHOWN_NEIGHBOURS).map((other) => (
            <li key={other}>
              <button
                type="button"
                className="gr-card-pill"
                onClick={() => {
                  pick(other)
                }}
              >
                {model.labels[other] ?? ''}
              </button>
            </li>
          ))}
          {near.length > SHOWN_NEIGHBOURS ? (
            <li className="gr-card-more">{text.cardMore(near.length - SHOWN_NEIGHBOURS)}</li>
          ) : null}
        </ul>
      )}
      {details !== null && details.tags.length > 0 ? (
        <p className="gr-card-tags">
          <span className="ui-visually-hidden">{text.cardTags}: </span>
          {details.tags.map((tag) => `#${tag}`).join(' ')}
        </p>
      ) : null}
      <p className="gr-card-path">{path}</p>
      <Button size="sm" variant="primary" onClick={open}>
        {text.cardOpen}
      </Button>
    </section>
  )
})
