import { Handle, NodeResizer, type NodeProps } from '@xyflow/react'
import { FileText, Image, Link2, Lock } from 'lucide-react'
import {
  createContext,
  memo,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import type { BoardNode } from '@/vault/board-format'
import { boardsStrings } from '@/features/boards/strings'
import { BoardText } from './BoardText'
import { MIN_SIZE, type Shape } from './edit'
import { FONT_FLOOR, fitFontSize, largestFontFor } from './fit'
import {
  POSITION,
  SIDES,
  colorOf,
  isOwnColor,
  fileName,
  kindOf,
  roleOf,
  type AnchorNode,
  type ObjectNode,
} from './flow'
import { webAddress } from './targets'

// How each object of a board is drawn, and edited in place: a sticky note (its letter shrinks to
// fit), free text, a shape with text, a card (text, a file of the vault, a link) and a frame.
// While its text is edited the object holds a plain text field with the Markdown as written; each
// letter goes to the board at once (the canvas keeps the steps), so a change from another device
// that arrives meanwhile is joined with what was typed and nothing typed is lost.

const text = boardsStrings.board

/** What the objects ask of the canvas. */
export interface CanvasActions {
  /** The text typed in an object, and the height it needs (it grows, never shrinks, as typed). */
  typeText: (id: string, value: string, height?: number) => void
  /** Editing the object's text ended: by the keyboard (the object keeps the focus) or a click. */
  endEditing: (id: string, how: 'keyboard' | 'blur') => void
  /** A resize ended: where the object is and its size. */
  resized: (id: string, box: { x: number; y: number; width: number; height: number }) => void
  openNote: (target: string) => void
}

export const CanvasActionsContext = createContext<CanvasActions>({
  typeText: () => undefined,
  endEditing: () => undefined,
  resized: () => undefined,
  openNote: () => undefined,
})

const IMAGE = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp)$/iu

/** The largest letter at which an element's content fits in it, set on it. */
function fitInto(element: HTMLElement, width: number, height: number): void {
  const fits = (px: number) => {
    element.style.fontSize = `${String(px)}px`
    return (
      element.scrollHeight <= element.clientHeight + 1 &&
      element.scrollWidth <= element.clientWidth + 1
    )
  }
  const chosen = fitFontSize(fits, FONT_FLOOR, largestFontFor(width, height))
  element.style.fontSize = `${String(chosen)}px`
}

/** A sticky note's or a shape's text, its letter as large as fits. */
function FittedText({
  value,
  width,
  height,
  onOpenNote,
}: {
  value: string
  width: number
  height: number
  onOpenNote: (target: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = box.current
    if (element === null) return
    const refit = () => {
      fitInto(element, width, height)
    }
    refit()
    // The Markdown reader arrives later and draws the same text otherwise: fit again then.
    const observer = new MutationObserver(refit)
    observer.observe(element, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
    }
  }, [value, width, height])
  return (
    <div ref={box} className="bc-fit">
      <BoardText text={value} onOpenNote={onOpenNote} />
    </div>
  )
}

/** The field an object's text is edited in. */
function TextEditor({
  object,
  fitted,
  centered,
  label,
}: {
  object: Extract<BoardNode, { type: 'text' }>
  fitted: boolean
  centered: boolean
  label: string
}) {
  const actions = useContext(CanvasActionsContext)
  const [value, setValue] = useState(object.text)
  const field = useRef<HTMLTextAreaElement>(null)
  const { id, width, height } = object

  useLayoutEffect(() => {
    const element = field.current
    if (element === null) return
    element.focus({ preventScroll: true })
    element.setSelectionRange(element.value.length, element.value.length)
  }, [])

  useLayoutEffect(() => {
    const element = field.current
    if (element === null || !fitted) return
    element.style.paddingTop = '0px'
    fitInto(element, width, height)
    if (!centered) return
    // A shape's text sits in its middle while typed too, as it is drawn.
    const kept = element.style.height
    element.style.height = '0px'
    const content = element.scrollHeight
    element.style.height = kept
    element.style.paddingTop = `${String(Math.max(0, (element.clientHeight - content) / 2))}px`
  }, [centered, fitted, value, width, height])

  return (
    <textarea
      ref={field}
      className="bc-editor nodrag nopan nowheel"
      aria-label={label}
      value={value}
      spellCheck
      onChange={(event) => {
        const element = event.currentTarget
        const next = element.value
        setValue(next)
        // Free text and cards grow to hold what is typed; a sticky note's letter shrinks instead.
        const missing = fitted ? 0 : element.scrollHeight - element.clientHeight
        actions.typeText(id, next, missing > 0 ? height + missing : undefined)
      }}
      onKeyDown={(event) => {
        const mod = event.metaKey || event.ctrlKey
        if (event.key === 'Escape' || (event.key === 'Enter' && mod)) {
          event.preventDefault()
          event.stopPropagation()
          actions.endEditing(id, 'keyboard')
        }
      }}
      onBlur={() => {
        // Another window taking the focus is not the end: the field has it again on return.
        if (document.hasFocus()) actions.endEditing(id, 'blur')
      }}
    />
  )
}

/** The outline of a diamond or a parallelogram (the other shapes are the object's own border). */
function Outline({ shape }: { shape: Shape }) {
  if (shape !== 'diamond' && shape !== 'parallelogram') return null
  return (
    <svg className="bc-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon
        points={shape === 'diamond' ? '50,1 99,50 50,99 1,50' : '18,1 99,1 82,99 1,99'}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function ObjectBody({ object, editing }: { object: BoardNode; editing: boolean }) {
  const actions = useContext(CanvasActionsContext)
  switch (object.type) {
    case 'text': {
      const kind = kindOf(object)
      const fitted = kind === 'sticky' || kind === 'shape'
      if (editing) {
        return (
          <TextEditor
            object={object}
            fitted={fitted}
            centered={kind === 'shape'}
            label={text.textLabel(roleOf(object))}
          />
        )
      }
      if (object.text.trim() === '') {
        return kind === 'text' ? (
          <div className="bc-text bc-placeholder">{text.textPlaceholder}</div>
        ) : null
      }
      return fitted ? (
        <FittedText
          value={object.text}
          width={object.width}
          height={object.height}
          onOpenNote={actions.openNote}
        />
      ) : (
        <BoardText text={object.text} onOpenNote={actions.openNote} />
      )
    }
    case 'file': {
      const Icon = IMAGE.test(object.file) ? Image : FileText
      return (
        <div className="bc-card">
          <Icon className="bc-card-icon" aria-hidden="true" />
          <span className="bc-card-title">
            {fileName(object.file).replace(/\.md$/iu, '')}
            {object.subpath === undefined ? null : (
              <span className="bc-card-sub">{object.subpath}</span>
            )}
          </span>
        </div>
      )
    }
    case 'link': {
      const href = webAddress(object.url)
      return (
        <div className="bc-card">
          <Link2 className="bc-card-icon" aria-hidden="true" />
          {href === null ? (
            <span className="bc-card-title bc-url" translate="no">
              {object.url}
            </span>
          ) : (
            <a
              className="bc-card-title bc-url nodrag"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              translate="no"
              tabIndex={-1}
              onClick={(event) => {
                event.stopPropagation()
              }}
            >
              {object.url}
            </a>
          )}
        </div>
      )
    }
    case 'group':
      return object.label === undefined || object.label === '' ? null : (
        <span className="bc-group-label">{object.label}</span>
      )
  }
}

/** One object of the board, drawn as its kind is. */
export const BoardObject = memo(function BoardObject({
  id,
  data,
  selected,
}: NodeProps<ObjectNode>) {
  const { object, editing, editable, resizable } = data
  const actions = useContext(CanvasActionsContext)
  const color = colorOf(object.color)
  const kind = kindOf(object)
  const style = color === null ? undefined : ({ '--bc-hue': color } as CSSProperties)
  const shape = kind === 'shape' ? (object.iztu?.shape ?? 'rect') : undefined
  // The object's box clips its text; the points that start arrows and the resize handles sit on
  // its border, half outside, so they are drawn beside it rather than in it.
  return (
    <>
      <div
        className="bc-object"
        data-type={object.type}
        data-kind={object.type === 'text' ? kind : undefined}
        data-shape={shape}
        data-colored={color === null ? undefined : ''}
        data-own-color={isOwnColor(object.color) ? '' : undefined}
        data-selected={selected ? '' : undefined}
        data-editing={editing ? '' : undefined}
        style={style}
      >
        {shape === undefined ? null : <Outline shape={shape} />}
        <ObjectBody object={object} editing={editing} />
      </div>
      {object.iztu?.locked === true ? <Lock className="bc-lock" aria-hidden="true" /> : null}
      {resizable ? (
        <NodeResizer
          isVisible
          minWidth={MIN_SIZE}
          minHeight={MIN_SIZE}
          keepAspectRatio={kind === 'sticky'}
          handleClassName="bc-resize-handle"
          lineClassName="bc-resize-line"
          onResizeEnd={(_event, box) => {
            actions.resized(id, box)
          }}
        />
      ) : null}
      {SIDES.map((side) => (
        <Handle
          key={side}
          id={side}
          type="source"
          position={POSITION[side]}
          isConnectable={editable && !editing}
          className="bc-handle"
          aria-hidden="true"
        />
      ))}
    </>
  )
}, same)

/** Drawn again only when what it shows changed (React Flow hands each object new props often). */
function same(a: NodeProps<ObjectNode>, b: NodeProps<ObjectNode>): boolean {
  return (
    a.selected === b.selected &&
    a.data.object === b.data.object &&
    a.data.editing === b.data.editing &&
    a.data.editable === b.data.editable &&
    a.data.resizable === b.data.resizable
  )
}

/** A loose end of an arrow: a dot to drag, seen while its arrow is selected. */
export const LooseEnd = memo(function LooseEnd({ selected }: NodeProps<AnchorNode>) {
  return (
    <div className="bc-anchor" data-selected={selected ? '' : undefined}>
      <Handle
        id="end"
        type="source"
        position={POSITION.top}
        isConnectable={false}
        className="bc-handle bc-handle-quiet"
      />
    </div>
  )
})
