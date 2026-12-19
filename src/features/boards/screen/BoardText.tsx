import { Fragment, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { MarkdownNode } from '@/kernel'
import { BoardServicesContext } from './services'
import { webAddress } from './targets'

// The text of an object as the notes read it: light Markdown (bold, italic, lists, code, links
// and `[[links]]` to notes), drawn as text, never as HTML. The notes' reader comes on demand;
// until it is there, and for text with nothing of Markdown in it, the text is drawn as it is. A
// link of the web opens in the browser as the notes' links do; a `[[link]]` opens its note beside
// the board. Neither takes the keyboard here: the properties of the object list them.

type Reader = (markdown: string) => MarkdownNode

let reader: Reader | null = null
let loading: Promise<Reader> | null = null

/**
 * The notes' reader, once loaded (null until then, and when it cannot be). It is asked for only
 * when `needed`: a board whose texts have nothing of Markdown never loads it.
 */
function useReader(needed: boolean): Reader | null {
  const { markdown } = useContext(BoardServicesContext)
  // The reader is a function: handed to useState as it is, React would call it as an initialiser.
  const [loaded, setLoaded] = useState<Reader | null>(() => reader)
  useEffect(() => {
    if (!needed || loaded !== null || markdown === null) return
    let current = true
    loading ??= markdown().then((made) => {
      reader = made
      return made
    })
    loading.then(
      (made) => {
        if (current) setLoaded(() => made)
      },
      () => {
        // Offline before it ever loaded: the text stays as it is, and a later board asks again.
        loading = null
      },
    )
    return () => {
      current = false
    }
  }, [loaded, markdown, needed])
  return loaded
}

/** Text with something of Markdown in it (emphasis, a list, a link, code, a heading, a quote). */
const MARKUP = /[*_`[\]~]|^\s{0,3}(?:#{1,6}|[-+>]|\d{1,9}[.)])\s|https?:\/\//mu

function inline(nodes: MarkdownNode[] | undefined, open: (target: string) => void): ReactNode[] {
  return (nodes ?? []).map((node, index) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={index}>{marked(node)}</Fragment>
      case 'hardBreak':
        return <br key={index} />
      case 'wikiLink': {
        const target = typeof node.attrs?.['target'] === 'string' ? node.attrs['target'] : ''
        const alias = typeof node.attrs?.['alias'] === 'string' ? node.attrs['alias'] : null
        if (node.attrs?.['embed'] === true || target === '')
          return <Fragment key={index}>{alias ?? target}</Fragment>
        return (
          <button
            key={index}
            type="button"
            className="bc-wiki nodrag"
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation()
              open(target)
            }}
          >
            {alias ?? target}
          </button>
        )
      }
      default:
        return <Fragment key={index}>{plain(node)}</Fragment>
    }
  })
}

function plain(node: MarkdownNode): string {
  if (typeof node.text === 'string') return node.text
  return (node.content ?? []).map(plain).join('')
}

function marked(node: MarkdownNode): ReactNode {
  let out: ReactNode = node.text ?? ''
  const marks = node.marks ?? []
  const has = (type: string) => marks.some((mark) => mark.type === type)
  if (has('code')) out = <code>{out}</code>
  if (has('strike')) out = <s>{out}</s>
  if (has('italic')) out = <em>{out}</em>
  if (has('bold')) out = <strong>{out}</strong>
  const link = marks.find((mark) => mark.type === 'link')
  const href = typeof link?.attrs?.['href'] === 'string' ? webAddress(link.attrs['href']) : null
  if (href !== null) {
    out = (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="nodrag"
        tabIndex={-1}
        onClick={(event) => {
          event.stopPropagation()
        }}
      >
        {out}
      </a>
    )
  }
  return out
}

function blocks(nodes: MarkdownNode[] | undefined, open: (target: string) => void): ReactNode[] {
  return (nodes ?? []).map((node, index) => block(node, open, index))
}

function block(node: MarkdownNode, open: (target: string) => void, key: number): ReactNode {
  switch (node.type) {
    case 'paragraph':
      return <p key={key}>{inline(node.content, open)}</p>
    case 'heading':
      // No headings inside an object: the page's outline is the app's, not the board's.
      return (
        <p key={key} className="bc-md-heading">
          {inline(node.content, open)}
        </p>
      )
    case 'blockquote':
      return <blockquote key={key}>{blocks(node.content, open)}</blockquote>
    case 'bulletList':
      return <ul key={key}>{blocks(node.content, open)}</ul>
    case 'taskList':
      return (
        <ul key={key} className="bc-md-tasks">
          {blocks(node.content, open)}
        </ul>
      )
    case 'orderedList':
      return <ol key={key}>{blocks(node.content, open)}</ol>
    case 'listItem':
      return <li key={key}>{blocks(node.content, open)}</li>
    case 'taskItem': {
      const done = node.attrs?.['checked'] === true
      return (
        <li key={key} data-done={done ? '' : undefined}>
          <span className="bc-md-box" aria-hidden="true">
            {done ? '☑' : '☐'}
          </span>
          {blocks(node.content, open)}
        </li>
      )
    }
    case 'codeBlock':
    case 'rawBlock':
      return (
        <pre key={key}>
          <code>{plain(node)}</code>
        </pre>
      )
    case 'horizontalRule':
      return <hr key={key} />
    default: {
      const words = plain(node)
      return words === '' ? null : <p key={key}>{words}</p>
    }
  }
}

/** An object's text: Markdown once the reader is there, else the text as it is. */
export function BoardText({
  text,
  onOpenNote,
}: {
  text: string
  onOpenNote: (target: string) => void
}) {
  const markup = MARKUP.test(text)
  const read = useReader(markup)
  const doc = useMemo(() => (read === null || !markup ? null : read(text)), [markup, read, text])
  if (doc === null) return <div className="bc-text">{text}</div>
  return <div className="bc-text bc-md">{blocks(doc.content, onOpenNote)}</div>
}
