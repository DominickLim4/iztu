import {
  Code,
  File,
  FileText,
  Image,
  Link2,
  PenLine,
  PenTool,
  Shapes,
  StickyNote,
  StickyNotes,
  Type,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Button } from '@/ui'
import type { Board, BoardColor } from '@/vault/board-format'
import {
  outlineBoard,
  type ListLink,
  type ListObject,
  type ListSection,
  type ObjectKind,
} from './list-model'
import { listStrings as text } from './list-strings'
import { PRESET_HUE, isPreset } from './sticky-colors'
import './list-view.css'

// The board as a list, the canvas's other view: for a screen reader and the keyboard, and for
// reading a large board in order. One heading per frame (and "Fora de molduras" for the rest),
// a real list of the objects under it in reading order, each with what it is, its colour, what it
// says and where its arrows go, and "Mostrar no quadro", which goes back to the canvas with the
// object in focus. Nothing here edits. Long boards come a page at a time.

const PAGE = 200

const ICON: Readonly<Record<ObjectKind, LucideIcon>> = {
  sticky: StickyNote,
  text: Type,
  shape: Shapes,
  code: Code,
  ink: PenLine,
  note: FileText,
  image: Image,
  drawing: PenTool,
  board: StickyNotes,
  file: File,
  link: Link2,
}

export interface ListViewProps {
  board: Board
  /** The board's name, for the list's own name. */
  name: string
  /** "Mostrar no quadro": back to the canvas with this object in focus. */
  onShow: (id: string) => void
}

/** A colour of the file as CSS: a preset's hue, a hex colour as it is; null for none or junk. */
function hueOf(color: BoardColor): string | null {
  if (isPreset(color)) return `var(--${PRESET_HUE[color]})`
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.test(color) ? color : null
}

function Swatch({ color }: { color: BoardColor }) {
  const hue = hueOf(color)
  if (hue === null) return null
  return (
    <span className="blv-color">
      <span
        className="blv-swatch"
        aria-hidden="true"
        style={{ '--blv-hue': hue } as CSSProperties}
      />
      {text.color[color] ?? text.customColor}
    </span>
  )
}

function Links({ links, of }: { links: readonly ListLink[]; of: string }) {
  if (links.length === 0) return null
  return (
    <ul className="blv-links" aria-label={text.links(of)}>
      {links.map((link, index) => (
        // Two arrows may join the same two objects the same way: the place tells them apart.
        <li key={index} className="blv-link">
          <span className="blv-way" aria-hidden="true">
            {text.wayMark[link.way]}
          </span>
          <span className="ui-visually-hidden">{`${text.wayWords[link.way]} `}</span>
          <span className={link.other === null ? 'blv-loose' : 'blv-other'}>
            {link.other ?? text.looseEnd}
          </span>
          {link.label === null ? null : <span className="blv-label">({link.label})</span>}
        </li>
      ))}
    </ul>
  )
}

function Item({ object, onShow }: { object: ListObject; onShow: (id: string) => void }) {
  const Icon = ICON[object.kind]
  const detail = object.shape !== null ? text.shape[object.shape] : object.language
  return (
    <li className="blv-item" data-kind={object.kind}>
      <span className="blv-icon" aria-hidden="true">
        <Icon />
      </span>
      <div className="blv-main">
        <p className="blv-meta">
          <span className="blv-kind">{text.kind[object.kind]}</span>
          {detail === null ? null : (
            <span className="blv-detail" translate={object.language === null ? undefined : 'no'}>
              {detail}
            </span>
          )}
          {object.color === null ? null : <Swatch color={object.color} />}
        </p>
        {object.kind === 'code' && object.text !== '' ? (
          <pre className="blv-code" translate="no">
            <code>{object.text}</code>
          </pre>
        ) : object.text === '' ? (
          object.kind === 'ink' ? null : (
            <p className="blv-text blv-none">{text.noText}</p>
          )
        ) : (
          <p
            className="blv-text"
            data-address={object.kind === 'link' ? '' : undefined}
            translate={object.kind === 'link' ? 'no' : undefined}
          >
            {object.text}
            {object.subpath === null ? null : <span className="blv-sub">{object.subpath}</span>}
          </p>
        )}
        <Links links={object.links} of={object.name} />
      </div>
      <Button
        size="sm"
        className="blv-show"
        aria-label={text.showLabel(object.name)}
        onClick={() => {
          onShow(object.id)
        }}
      >
        {text.show}
      </Button>
    </li>
  )
}

function Section({
  section,
  objects,
  onShow,
}: {
  section: ListSection
  /** The objects of the section shown now (a page may end inside it). */
  objects: readonly ListObject[]
  onShow: (id: string) => void
}) {
  const headingId = useId()
  const title =
    section.id === null ? text.outside : section.label === '' ? text.unnamedFrame : section.label
  return (
    <div className="blv-section" data-frame={section.id === null ? undefined : ''}>
      <div className="blv-section-head">
        <h2 id={headingId} className="blv-heading">
          {title}
        </h2>
        <span className="blv-count">{text.frameCount(section.objects.length)}</span>
      </div>
      <Links links={section.links} of={title} />
      {section.objects.length === 0 ? (
        <p className="blv-empty-frame">{text.frameEmpty}</p>
      ) : (
        <ul className="blv-items" aria-labelledby={headingId}>
          {objects.map((object) => (
            <Item key={object.id} object={object} onShow={onShow} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function ListView({ board, name, onShow }: ListViewProps) {
  const outline = useMemo(() => outlineBoard(board), [board])
  const [limit, setLimit] = useState(PAGE)
  const column = useRef<HTMLDivElement>(null)
  /** After "Mostrar mais": the place of the first object it brought, which takes the focus. */
  const arrived = useRef<number | null>(null)
  useEffect(() => {
    if (arrived.current === null) return
    // The objects' buttons are in reading order: the n-th is the n-th object.
    column.current?.querySelectorAll<HTMLElement>('.blv-show')[arrived.current]?.focus()
    arrived.current = null
  }, [limit])
  const total = outline.objects
  // The sections shown, each with its objects on this page; past the page nothing more is shown
  // (an empty frame included) until "Mostrar mais".
  const shown: { section: ListSection; objects: readonly ListObject[] }[] = []
  let room = limit
  for (const section of outline.sections) {
    if (room <= 0 && total > limit) break
    const objects = section.objects.slice(0, Math.max(0, room))
    room -= objects.length
    shown.push({ section, objects })
  }
  const showing = Math.min(limit, total)
  // A board without frames is one list, with no heading of its own.
  const plain = outline.frames === 0

  return (
    <section className="blv" aria-label={text.region(name)}>
      <div ref={column} className="blv-column">
        {outline.sections.length === 0 ? (
          <p className="blv-summary">{text.boardEmpty}</p>
        ) : (
          <p className="blv-summary">{text.summary(outline)}</p>
        )}
        {plain && shown[0] !== undefined ? (
          <ul className="blv-items">
            {shown[0].objects.map((object) => (
              <Item key={object.id} object={object} onShow={onShow} />
            ))}
          </ul>
        ) : (
          shown.map(({ section, objects }) => (
            <Section key={section.id ?? ''} section={section} objects={objects} onShow={onShow} />
          ))
        )}
        {total > limit ? (
          <div className="blv-more">
            <span>{text.shown(showing, total)}</span>
            <Button
              size="sm"
              onClick={() => {
                // The button may go with the last page: the keyboard goes on where the page starts.
                arrived.current = limit
                setLimit(limit + PAGE)
              }}
            >
              {text.more(Math.min(PAGE, total - limit))}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
