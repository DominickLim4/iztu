import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
  type AriaLabelConfig,
  type EdgeChangeset,
  type FinalConnectionState,
  type NodeChangeset,
  type Viewport,
} from '@xyflow/react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import type { VaultPath } from '@/platform/types'
import { IconButton, isTypingTarget } from '@/ui'
import { reducedMotion } from '@/ui/motion'
import {
  formatBoard,
  parseBoard,
  type Board,
  type BoardColor,
  type BoardNode,
  type BoardSide,
} from '@/vault/board-format'
import { boardsStrings } from '@/features/boards/strings'
import { cameraOf, withCamera, type Camera } from './camera'
import { Properties, Toolbar } from './chrome'
import { Connector, LabelActionsContext, type LabelActions } from './Connector'
import {
  MAX_PASTED_TEXT,
  arrowsOf,
  bringToFront,
  connect,
  copyOf,
  createObject,
  duplicate,
  moveBy,
  pasteInto,
  readingOrder,
  removeObjects,
  roomFor,
  sendToBack,
  setArrowStyle,
  setColor,
  setGeometry,
  setLocked,
  setLooseEnd,
  setShape,
  setSize,
  setText,
  sidePoint,
  facing,
  type ArrowStyle,
  type End,
  type Geometry,
  type Point,
} from './edit'
import {
  ANCHOR,
  anchorOf,
  centerOf,
  connectionsOf,
  describe,
  fileEdge,
  looseEdge,
  objectNode,
  roleOf,
  type ConnectorEdge,
  type FlowNode,
} from './flow'
import { EMPTY_HISTORY, canRedo, canUndo, record, redo, undo } from './history'
import { boardKeyAction, type BoardAction, type MadeKind, type Tool } from './keys'
import { BoardObject, CanvasActionsContext, LooseEnd, type CanvasActions } from './objects'
import { BoardServicesContext, type BoardServices } from './services'
import { fileTarget, textLinks, webAddress, type TextLink } from './targets'
import '@xyflow/react/dist/base.css'
import './board-canvas.css'
import './board-editor.css'

const text = boardsStrings.board

// The board's canvas: React Flow draws the objects (sticky notes, text, shapes, notes and other
// files, links, frames) and the arrows between them, and the person edits them there. Every
// change is a whole board handed to `change` (the buffer saves it), in whole numbers, and a step
// of the canvas' own history (undo, redo). Moving, resizing and typing show at once and become
// one step each when the gesture ends (typing: at each pause). The tools and the properties of
// the selection sit over the canvas; the keyboard reaches everything (see ./keys). Loaded with
// React Flow, on demand, when a board is shown.

export interface BoardCanvasProps {
  board: Board
  /** A change the person made: the whole board after it. */
  change: (next: Board) => void
  /**
   * The board as it is now: a change from another device may have been joined since this was
   * drawn. Absent: `board` is.
   */
  latest?: () => Board
  readOnly: boolean
  label: string
  /**
   * An object to bring into view, chosen and with the keyboard (the list's "Mostrar no quadro").
   * Done once for each `seq`: asking again for the same object is a new `seq`.
   */
  focusObject?: { id: string; seq: number } | undefined
  /** The object asked for is in view, chosen, and has the keyboard. */
  onObjectShown?: ((id: string) => void) | undefined
}

/** What React Flow says to assistive technology, in the app's language. */
const ARIA: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': '',
  'node.a11yDescription.keyboardDisabled': '',
  'node.a11yDescription.ariaLiveMessage': ({ x, y }) => text.moved(x, y),
  'edge.a11yDescription.default': '',
  'controls.ariaLabel': text.controls,
  'controls.zoomIn.ariaLabel': text.zoomIn,
  'controls.zoomOut.ariaLabel': text.zoomOut,
  'controls.fitView.ariaLabel': text.fit,
  'controls.interactive.ariaLabel': text.controls,
  'minimap.ariaLabel': text.minimap,
  'handle.ariaLabel': text.handle,
}

const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
/** Under this zoom the board is seen from far away: the objects' text is not drawn. */
const FAR_ZOOM = 0.35
/** Fitting the view leaves room for the tools (left), the properties (top) and the camera. */
const FIT = {
  padding: { top: '72px', right: '56px', bottom: '64px', left: '76px' },
  maxZoom: 1,
} as const
const NODE_TYPES = { object: BoardObject, anchor: LooseEnd }
const EDGE_TYPES = { connector: Connector }
const PRO = { hideAttribution: true }
const CONNECTION_LINE = { stroke: 'var(--accent)', strokeWidth: 2 }
/** A loose arrow shorter than this (in the board's units) was a slip, not an arrow. */
const MIN_LOOSE = 16
/** What the board's own clipboard type is called, for a copy that goes through the system. */
const CLIP_TYPE = 'web application/x-iztu-board'

/** Under reduced motion the camera jumps: no glide. */
function glide(): number {
  return reducedMotion() ? 0 : 200
}

/** A new object's id: 16 hex digits, as Obsidian makes them. */
function makeId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Opens a web address in the browser, as a link of the notes does. */
function openWeb(href: string): void {
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.target = '_blank'
  anchor.rel = 'noopener noreferrer'
  anchor.click()
}

// ---- the clipboard, shared by the boards of this page ------------------------------------------

interface Clip {
  board: Board
  /** The objects' text, as the system's clipboard gets it. */
  text: string
}

let clip: Clip | null = null

function clipText(board: Board): string {
  return board.nodes
    .map((node) =>
      node.type === 'text'
        ? node.text
        : node.type === 'link'
          ? node.url
          : node.type === 'file'
            ? node.file
            : (node.label ?? ''),
    )
    .filter((each) => each.trim() !== '')
    .join('\n\n')
}

// ---- selection -------------------------------------------------------------------------------

interface Selection {
  nodes: ReadonlySet<string>
  arrows: ReadonlySet<string>
}

const NOTHING: Selection = { nodes: new Set(), arrows: new Set() }

function only(ids: { nodes?: Iterable<string>; arrows?: Iterable<string> }): Selection {
  return { nodes: new Set(ids.nodes ?? []), arrows: new Set(ids.arrows ?? []) }
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

type Editing = { id: string; kind: 'text' | 'label' } | null

/** The camera's own buttons, at the bottom right, in the app's look. */
function CameraButtons() {
  const flow = useReactFlow()
  return (
    <Panel position="bottom-right" className="bc-camera" role="group" aria-label={text.controls}>
      <IconButton
        label={text.zoomIn}
        icon={<ZoomIn />}
        onClick={() => void flow.zoomIn({ duration: glide() })}
      />
      <IconButton
        label={text.zoomOut}
        icon={<ZoomOut />}
        onClick={() => void flow.zoomOut({ duration: glide() })}
      />
      <IconButton
        label={text.fit}
        icon={<Maximize />}
        shortcut="⇧1"
        onClick={() => void flow.fitView({ ...FIT, duration: glide() })}
      />
    </Panel>
  )
}

function noSubscribe(): () => void {
  return () => undefined
}

function noCameras(): null {
  return null
}

export default function BoardCanvas(props: BoardCanvasProps) {
  const services = useContext(BoardServicesContext)
  const { cameras, path } = services
  const kept = useSyncExternalStore(
    cameras?.subscribe ?? noSubscribe,
    cameras?.getSnapshot ?? noCameras,
    noCameras,
  )
  // The camera the board opens with: where it was looked at last on this device, else fitted. The
  // device answers in a moment; the canvas waits for it so the board does not jump.
  const ready = cameras === null || kept !== null
  const camera = kept === null || path === null ? null : cameraOf(kept, path)

  return (
    <ReactFlowProvider>
      <Region label={props.label}>
        {ready ? <Editor {...props} services={services} path={path} camera={camera} /> : null}
        {props.board.nodes.length === 0 ? (
          <div className="bc-empty">
            <p role="status">{text.empty}</p>
            {props.readOnly ? null : <p className="bc-empty-hint">{text.emptyHint}</p>}
          </div>
        ) : null}
      </Region>
    </ReactFlowProvider>
  )
}

/**
 * The board's region. Seen from far away it says so in one attribute (`data-far`), which the
 * styles hand down to every object: crossing the line draws no object again by itself.
 */
function Region({ label, children }: { label: string; children: ReactNode }) {
  const far = useViewportStore((state) => state.transform[2] < FAR_ZOOM)
  return (
    <div className="bc" role="region" aria-label={label} data-far={far ? '' : undefined}>
      {children}
    </div>
  )
}

interface EditorProps extends BoardCanvasProps {
  services: BoardServices
  path: VaultPath | null
  camera: Camera | null
}

function Editor({
  board,
  change,
  latest,
  readOnly,
  label,
  focusObject,
  onObjectShown,
  services,
  path,
  camera,
}: EditorProps) {
  const flow = useReactFlow<FlowNode, ConnectorEdge>()
  // Where the camera starts is read once: later moves are kept, not followed. A board seen before
  // opens where it was left; one with objects, fitted to them; an empty one at the origin, at full
  // size (fitting it would wait for the first object and then move the view under the person). One
  // opened to show an object starts at the origin too, and goes to the object at once.
  const [opening] = useState<Viewport | null>(
    () =>
      camera ??
      (board.nodes.length + board.arrows.length === 0 || focusObject !== undefined
        ? { x: 0, y: 0, zoom: 1 }
        : null),
  )
  const surface = useRef<HTMLDivElement>(null)
  const hintId = useId()
  const [tool, setTool] = useState<Tool>('select')
  const [picked, setPicked] = useState<Selection>(NOTHING)
  const [editing, setEditing] = useState<Editing>(null)
  const [shown, setShown] = useState<ReadonlyMap<string, Box>>(() => new Map())
  const [linkFrom, setLinkFrom] = useState<string | null>(null)
  const [said, setSaid] = useState({ message: '', count: 0 })
  const [undoable, setUndoable] = useState({ undo: false, redo: false })

  const history = useRef(EMPTY_HISTORY)
  const drawn = useRef(board)
  const dragStart = useRef<Map<string, Point> | null>(null)
  const shift = useRef(false)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const focusAfter = useRef<string | null>(null)
  const pasteWaiting = useRef(false)

  useLayoutEffect(() => {
    drawn.current = board
  }, [board])

  /** The board now (a change joined from elsewhere included). */
  const current = (): Board => latest?.() ?? drawn.current

  // The selection, without what is gone from the board (deleted here or elsewhere).
  const byId = useMemo(() => new Map(board.nodes.map((node) => [node.id, node])), [board])
  const selection = useMemo<Selection>(() => {
    const arrows = new Set(arrowsOf(board).map((arrow) => arrow.id))
    return {
      nodes: new Set([...picked.nodes].filter((id) => byId.has(id))),
      arrows: new Set([...picked.arrows].filter((id) => arrows.has(id))),
    }
  }, [board, byId, picked])

  const say = (message: string) => {
    setSaid((now) => ({ message, count: now.count + 1 }))
  }

  /** Hands the board to the buffer as one step of the history (or part of the last, by group). */
  const commit = (next: Board, group?: string): boolean => {
    if (readOnly) return false
    const before = current()
    if (next === before) return false
    const after = record(history.current, before, next, {
      at: Date.now(),
      ...(group === undefined ? {} : { group }),
    })
    if (after === history.current) return false
    history.current = after
    drawn.current = next
    change(next)
    setUndoable({ undo: canUndo(after), redo: canRedo(after) })
    return true
  }

  const full = () => {
    services.announce(text.full, 'negative')
  }

  // ---- the board drawn -------------------------------------------------------------------------

  const { nodes, edges } = useMemo(() => {
    const editable = !readOnly && tool === 'select'
    const alone = selection.nodes.size === 1 && selection.arrows.size === 0
    const boxOf = (node: BoardNode): BoardNode => {
      const box = shown.get(node.id)
      return box === undefined ? node : { ...node, ...box }
    }
    const placed = new Map(board.nodes.map((node) => [node.id, boxOf(node)]))
    const stacked = [
      ...board.nodes.filter((node) => node.type === 'group'),
      ...board.nodes.filter((node) => node.type !== 'group'),
    ]
    const flowNodes: FlowNode[] = stacked.map((object) =>
      objectNode(object, {
        selected: selection.nodes.has(object.id),
        alone,
        editing: editing?.kind === 'text' && editing.id === object.id,
        editable,
        selectable: tool !== 'hand',
        shown: shown.get(object.id) ?? null,
      }),
    )
    const flowEdges: ConnectorEdge[] = []
    for (const arrow of board.edges) {
      const from = placed.get(arrow.fromNode)
      const to = placed.get(arrow.toNode)
      if (from === undefined || to === undefined) continue
      flowEdges.push(
        fileEdge(arrow, from, to, {
          selected: selection.arrows.has(arrow.id),
          editing: editing?.kind === 'label' && editing.id === arrow.id,
          selectable: tool !== 'hand',
        }),
      )
    }
    for (const arrow of board.arrows) {
      const made = looseEdge(
        arrow,
        placed,
        {
          selected: selection.arrows.has(arrow.id),
          editing: editing?.kind === 'label' && editing.id === arrow.id,
          selectable: tool !== 'hand',
          editable,
        },
        (end) => {
          const box = shown.get(`~${end}~${arrow.id}`)
          return box === undefined ? null : { x: box.x + ANCHOR, y: box.y + ANCHOR }
        },
      )
      if (made === null) continue
      flowEdges.push(made.edge)
      flowNodes.push(...made.anchors)
    }
    return { nodes: flowNodes, edges: flowEdges }
  }, [board, editing, readOnly, selection, shown, tool])

  // ---- focus -----------------------------------------------------------------------------------

  const elementOf = (id: string): HTMLElement | SVGElement | null => {
    const root = surface.current
    if (root === null) return null
    const key = CSS.escape(id)
    return (
      root.querySelector<HTMLElement>(`.react-flow__node[data-id="${key}"]`) ??
      root.querySelector<SVGElement>(`.react-flow__edge[data-id="${key}"]`)
    )
  }

  // After a render that drew it, the object asked for gets the keyboard.
  useLayoutEffect(() => {
    const id = focusAfter.current
    if (id === null) return
    focusAfter.current = null
    if (id === '') {
      surface.current?.focus({ preventScroll: true })
      return
    }
    // An arrow is drawn by React Flow a moment after the render that made it: wait a few frames.
    let frames = 0
    const attempt = () => {
      const element = elementOf(id)
      if (element !== null) element.focus({ preventScroll: true })
      else if (++frames < 10) requestAnimationFrame(attempt)
    }
    attempt()
  })

  const focusSoon = (id: string | null) => {
    focusAfter.current = id ?? ''
  }

  /** The object with the keyboard is gone from the board: the keyboard stays on the canvas. */
  const keepFocusIn = (next: Board) => {
    const item = document.activeElement?.closest(
      '.react-flow__node[data-id], .react-flow__edge[data-id]',
    )
    const id = item?.getAttribute('data-id')
    if (id === undefined || id === null) return
    const arrow = anchorOf(id)?.arrow ?? id
    const there =
      next.nodes.some((node) => node.id === arrow) ||
      arrowsOf(next).some((each) => each.id === arrow)
    if (!there) focusSoon(null)
  }

  /** Moves the camera so the object is in view, when it is not. */
  const reveal = (object: BoardNode) => {
    const root = surface.current
    if (root === null) return
    const view = flow.getViewport()
    const width = root.clientWidth
    const height = root.clientHeight
    const left = object.x * view.zoom + view.x
    const top = object.y * view.zoom + view.y
    const right = left + object.width * view.zoom
    const bottom = top + object.height * view.zoom
    if (left >= 0 && top >= 0 && right <= width && bottom <= height) return
    const center = centerOf(object)
    void flow.setCenter(center.x, center.y, { zoom: view.zoom, duration: glide() })
  }

  /**
   * Brings an object to the middle of the view (back to full size when the board is seen from far
   * away), then chooses it and gives it the keyboard. False while the view is not ready yet.
   */
  const showObject = (id: string, first: boolean): boolean => {
    const object = current().nodes.find((node) => node.id === id)
    if (object === undefined) return true
    const root = surface.current
    if (root === null || root.clientWidth === 0 || !flow.viewportInitialized) return false
    const center = centerOf(object)
    const zoom = flow.getZoom() < FAR_ZOOM ? 1 : flow.getZoom()
    // Opened to show it: the view goes there at once; already open: it glides there.
    void flow.setCenter(center.x, center.y, { zoom, duration: first ? 0 : glide() }).then(() => {
      const chosen = only({ nodes: [id] })
      setPicked(chosen)
      elementOf(id)?.focus({ preventScroll: true })
      say(describeSelection(chosen, current()))
      onObjectShown?.(id)
    })
    return true
  }

  /** The middle of what is in view, in the board's units. */
  const viewCenter = (): Point => {
    const root = surface.current
    if (root === null) return { x: 0, y: 0 }
    const box = root.getBoundingClientRect()
    return flow.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
  }

  const describeSelection = (next: Selection, state: Board): string => {
    if (next.nodes.size + next.arrows.size > 1)
      return text.said.many(next.nodes.size + next.arrows.size)
    const [nodeId] = next.nodes
    if (nodeId !== undefined) {
      const object = state.nodes.find((node) => node.id === nodeId)
      if (object === undefined) return ''
      return text.said.selected(roleOf(object), describe(object), connectionsOf(state, nodeId))
    }
    const [arrowId] = next.arrows
    const element = arrowId === undefined ? null : elementOf(arrowId)
    return element === null ? '' : text.said.arrow(element.getAttribute('aria-label') ?? '')
  }

  // ---- making and changing ---------------------------------------------------------------------

  const create = (kind: MadeKind, at: Point = viewCenter()) => {
    if (readOnly) return
    const made = createObject(current(), kind, at, makeId)
    if (made === null) {
      full()
      return
    }
    commit(made.board)
    setTool('select')
    setPicked(only({ nodes: [made.id] }))
    setEditing({ id: made.id, kind: 'text' })
    const object = made.board.nodes.at(-1)
    if (object !== undefined) say(text.said.created(roleOf(object)))
  }

  const lockedOut = (ids: Iterable<string>): boolean => {
    const board = current()
    for (const id of ids) {
      if (board.nodes.find((node) => node.id === id)?.iztu?.locked === true) return true
    }
    return false
  }

  const startEditing = (id: string) => {
    if (readOnly) return
    const object = current().nodes.find((node) => node.id === id)
    if (object === undefined) return
    if (object.iztu?.locked === true) {
      say(text.said.lockedObject)
      return
    }
    if (object.type === 'text') {
      setPicked(only({ nodes: [id] }))
      setEditing({ id, kind: 'text' })
    }
  }

  const openObject = (object: BoardNode) => {
    if (object.type === 'file') {
      const target = fileTarget(object.file)
      if (target === null) services.announce(text.fileOutside, 'negative')
      else services.openFile(target)
    } else if (object.type === 'link') {
      const href = webAddress(object.url)
      if (href === null) services.announce(text.linkRefused, 'negative')
      else openWeb(href)
    }
  }

  const openNote = (target: string) => {
    services.resolveLink(target).then(
      (found) => {
        if (found === null) services.announce(text.noteMissing(target), 'negative')
        else services.openFile(found)
      },
      () => {
        services.announce(text.noteMissing(target), 'negative')
      },
    )
  }

  const openLink = (link: TextLink) => {
    if (link.kind === 'web') openWeb(link.href)
    else openNote(link.target)
  }

  /** An arrow from an object to another object or to a point (loose). */
  const link = (from: { node: string; side?: BoardSide }, to: End): string | null => {
    const board = current()
    const made = connect(board, from, to, makeId)
    if (made === null) {
      if (!roomFor(board, 1)) full()
      return null
    }
    commit(made.board)
    const names = [from, to].map((end) => {
      if (!('node' in end)) return null
      const node = board.nodes.find((each) => each.id === end.node)
      return node === undefined ? null : describe(node)
    })
    const [first, second] = names
    say(first != null && second != null ? text.said.linked(first, second) : '')
    return made.id
  }

  const remove = () => {
    if (selection.nodes.size + selection.arrows.size === 0) return
    const before = current()
    const next = removeObjects(before, selection.nodes, selection.arrows)
    if (next === before) {
      if (lockedOut(selection.nodes)) say(text.said.lockedObject)
      return
    }
    const gone =
      before.nodes.length -
      next.nodes.length +
      (before.edges.length - next.edges.length) +
      (before.arrows.length - next.arrows.length)
    commit(next)
    setPicked(NOTHING)
    say(text.said.removed(gone))
    focusSoon(null)
  }

  const nudge = (dx: number, dy: number) => {
    const ids = [...selection.nodes, ...selection.arrows]
    if (ids.length === 0) {
      // Nothing selected: the arrows move the camera, as a drag of the background does.
      const view = flow.getViewport()
      void flow.setViewport({ x: view.x - dx * 3, y: view.y - dy * 3, zoom: view.zoom })
      return
    }
    if (lockedOut(selection.nodes)) {
      say(text.said.lockedObject)
      return
    }
    commit(moveBy(current(), ids, dx, dy), `nudge:${ids.join(',')}`)
    const [first] = selection.nodes
    const moved =
      first === undefined ? undefined : drawn.current.nodes.find((node) => node.id === first)
    if (moved !== undefined) say(text.moved(moved.x, moved.y))
  }

  /** Tab and Shift+Tab: the next object (then the arrows) in reading order; false past the ends. */
  const walk = (direction: 1 | -1): boolean => {
    const board = current()
    const order = [
      ...readingOrder(board),
      ...board.edges
        .filter((each) => byId.has(each.fromNode) && byId.has(each.toNode))
        .map((each) => each.id),
      ...board.arrows.map((each) => each.id),
    ]
    if (order.length === 0) return false
    const active = document.activeElement
    const item = active?.closest('.react-flow__node[data-id], .react-flow__edge[data-id]') ?? null
    let at = -1
    if (item !== null) {
      const id = item.getAttribute('data-id') ?? ''
      at = order.indexOf(anchorOf(id)?.arrow ?? id)
    } else if (selection.nodes.size + selection.arrows.size === 1) {
      at = order.indexOf([...selection.nodes, ...selection.arrows][0] ?? '')
    }
    if (at === -1 && direction === -1) return false
    const next = at + direction
    if (next < 0 || next >= order.length) return false
    const id = order[next] ?? ''
    const object = board.nodes.find((node) => node.id === id)
    const chosen = object === undefined ? only({ arrows: [id] }) : only({ nodes: [id] })
    if (linkFrom === null) setPicked(chosen)
    if (object !== undefined) reveal(object)
    elementOf(id)?.focus({ preventScroll: true })
    say(describeSelection(chosen, board))
    return true
  }

  const enter = () => {
    const board = current()
    const active = document.activeElement?.closest(
      '.react-flow__node[data-id], .react-flow__edge[data-id]',
    )
    const id =
      active?.getAttribute('data-id') ??
      (selection.nodes.size + selection.arrows.size === 1
        ? [...selection.nodes, ...selection.arrows][0]
        : undefined)
    if (id === undefined) return false
    if (linkFrom !== null) {
      if (id !== linkFrom && byId.has(id)) {
        const from = board.nodes.find((node) => node.id === linkFrom)
        const to = board.nodes.find((node) => node.id === id)
        if (from !== undefined && to !== undefined) {
          const made = link(
            { node: from.id, side: facing(from, centerOf(to)) },
            { node: to.id, side: facing(to, centerOf(from)) },
          )
          // The new arrow is chosen and has the keyboard, as one drawn with the mouse is chosen:
          // Enter names it, the properties change it, Tab goes on from it.
          if (made !== null) {
            setPicked(only({ arrows: [made] }))
            focusSoon(made)
          }
        }
      }
      setLinkFrom(null)
      setTool('select')
      return true
    }
    const object = board.nodes.find((node) => node.id === id)
    if (object === undefined) {
      if (!readOnly && arrowsOf(board).some((arrow) => arrow.id === id)) {
        setPicked(only({ arrows: [id] }))
        setEditing({ id, kind: 'label' })
      }
      return true
    }
    if (object.type === 'text') startEditing(id)
    else openObject(object)
    return true
  }

  const escape = (): boolean => {
    if (linkFrom !== null || tool === 'arrow') {
      setLinkFrom(null)
      setTool('select')
      say(text.said.linkCancelled)
      return true
    }
    if (tool === 'hand') {
      setTool('select')
      return true
    }
    if (selection.nodes.size + selection.arrows.size > 0) {
      setPicked(NOTHING)
      return true
    }
    return false
  }

  const chooseTool = (next: Tool) => {
    setTool(next)
    setLinkFrom(null)
    if (next === 'arrow') {
      const [from] = selection.nodes
      const object = from === undefined ? undefined : byId.get(from)
      if (selection.nodes.size === 1 && object !== undefined) {
        setLinkFrom(object.id)
        say(text.said.linkFrom(describe(object)))
        return
      }
      setPicked(NOTHING)
      say(text.said.linkPick)
      return
    }
    say(text.said.tool(next === 'hand' ? text.tools.hand : text.tools.select))
  }

  const step = (which: 'undo' | 'redo') => {
    if (readOnly) return
    setEditing(null)
    const result = (which === 'undo' ? undo : redo)(history.current, current())
    history.current = result.history
    setUndoable({ undo: canUndo(result.history), redo: canRedo(result.history) })
    if (result.board === null) {
      say(which === 'undo' ? text.said.nothingToUndo : text.said.nothingToRedo)
      return
    }
    drawn.current = result.board
    change(result.board)
    keepFocusIn(result.board)
    say(which === 'undo' ? text.said.undone : text.said.redone)
  }

  const run = (action: BoardAction): boolean => {
    switch (action.kind) {
      case 'tool':
        if (readOnly && action.tool === 'arrow') return true
        chooseTool(action.tool)
        return true
      case 'create':
        create(action.object)
        return true
      case 'fit':
        void flow.fitView({ ...FIT, duration: glide() })
        return true
      case 'undo':
      case 'redo':
        step(action.kind)
        return true
      case 'duplicate': {
        if (readOnly || selection.nodes.size === 0) return true
        const made = duplicate(current(), selection.nodes, makeId)
        if (made === null) {
          full()
          return true
        }
        commit(made.board)
        setPicked(only({ nodes: made.ids }))
        say(text.said.duplicated(made.ids.length))
        return true
      }
      case 'delete':
        remove()
        return true
      case 'front':
      case 'back':
        if (selection.nodes.size === 0) return true
        commit((action.kind === 'front' ? bringToFront : sendToBack)(current(), selection.nodes))
        say(action.kind === 'front' ? text.said.front : text.said.back)
        return true
      case 'lock': {
        if (selection.nodes.size === 0 || readOnly) return true
        const lock = ![...selection.nodes].every((id) => byId.get(id)?.iztu?.locked === true)
        commit(setLocked(current(), selection.nodes, lock))
        say(lock ? text.said.locked : text.said.unlocked)
        return true
      }
      case 'select-all': {
        const all = only({
          nodes: board.nodes.map((node) => node.id),
          arrows: arrowsOf(board).map((arrow) => arrow.id),
        })
        setPicked(all)
        say(text.said.many(all.nodes.size + all.arrows.size))
        return true
      }
      case 'nudge':
        if (readOnly) return true
        nudge(action.dx, action.dy)
        return true
      case 'walk':
        return walk(action.direction)
      case 'enter':
        return enter()
      case 'escape':
        return escape()
    }
  }

  // ---- the clipboard ---------------------------------------------------------------------------

  const takeClip = (): Clip | null => {
    if (selection.nodes.size + selection.arrows.size === 0) return null
    const copied = copyOf(current(), selection.nodes, selection.arrows)
    if (copied.nodes.length + copied.arrows.length === 0) return null
    return { board: copied, text: clipText(copied) }
  }

  /** Where a paste lands: under the pointer when it is over the board, else in the middle. */
  const pastePoint = (): Point => {
    const root = surface.current
    const at = pointer.current
    if (root !== null && at !== null) {
      const box = root.getBoundingClientRect()
      if (at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom) {
        return flow.screenToFlowPosition(at)
      }
    }
    return viewCenter()
  }

  const pasteBoard = (pasted: Board) => {
    if (readOnly) return
    const made = pasteInto(current(), pasted, pastePoint(), makeId)
    if (made === null) {
      if (pasted.nodes.length + pasted.arrows.length > 0) full()
      return
    }
    commit(made.board)
    setPicked(only({ nodes: made.ids }))
    say(text.said.pasted(made.ids.length))
  }

  const pasteText = (value: string) => {
    if (readOnly) return
    const trimmed = value.trim().slice(0, MAX_PASTED_TEXT)
    if (trimmed === '') return
    const made = createObject(current(), 'sticky', pastePoint(), makeId, trimmed)
    if (made === null) {
      full()
      return
    }
    commit(made.board)
    setPicked(only({ nodes: [made.id] }))
    say(text.said.pasted(1))
  }

  const onCopy = (event: ReactClipboardEvent) => {
    if (isTypingTarget(event.target as Element) || editing !== null) return
    const copied = clip
    if (copied === null || selection.nodes.size + selection.arrows.size === 0) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', copied.text)
    event.clipboardData.setData(CLIP_TYPE, formatBoard(copied.board))
  }

  const onPaste = (event: ReactClipboardEvent) => {
    if (isTypingTarget(event.target as Element) || editing !== null) return
    pasteWaiting.current = false
    event.preventDefault()
    const own = event.clipboardData.getData(CLIP_TYPE)
    if (own !== '') {
      const parsed = parseBoard(own)
      if (parsed.ok) {
        pasteBoard(parsed.board)
        return
      }
    }
    const plain = event.clipboardData.getData('text/plain')
    // Text from elsewhere becomes a sticky note; what this page copied comes back as it was.
    if (plain.trim() !== '' && plain !== clip?.text) pasteText(plain)
    else if (clip !== null) pasteBoard(clip.board)
  }

  /** ⌘C, ⌘X and ⌘V on the board (the browser may not send a copy where nothing is typed). */
  const clipboardKey = (event: ReactKeyboardEvent): boolean => {
    const mod = services.apple ? event.metaKey : event.ctrlKey
    if (!mod || event.altKey || event.shiftKey) return false
    const key = /^Key([CXV])$/.exec(event.code)?.[1] ?? event.key.toUpperCase()
    if (key === 'C' || key === 'X') {
      const taken = takeClip()
      if (taken === null) return false
      clip = taken
      if (key === 'X' && !readOnly) remove()
      return true
    }
    if (key === 'V') {
      if (readOnly) return false
      // The paste event comes right after this key, with the system's clipboard; when the browser
      // sends none (nothing typed here), the board's own clipboard is pasted.
      pasteWaiting.current = true
      setTimeout(() => {
        if (!pasteWaiting.current) return
        pasteWaiting.current = false
        if (clip !== null) pasteBoard(clip.board)
      }, 0)
      return true
    }
    return false
  }

  // ---- keys ------------------------------------------------------------------------------------

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.defaultPrevented) return
    const target = event.target as Element
    if (isTypingTarget(target)) return
    // The app's shortcuts first (the palette, saving, the sidebar), as everywhere else.
    if (services.shortcut(event.nativeEvent)) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    const inChrome = target.closest('.bc-chrome, .react-flow__panel') !== null
    if (!inChrome && clipboardKey(event)) return
    const action = boardKeyAction(event, services.apple)
    if (action === null) return
    if (inChrome && !['tool', 'create', 'undo', 'redo', 'fit'].includes(action.kind)) return
    if (run(action)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  // ---- what React Flow reports -----------------------------------------------------------------

  const onNodesChange = (changeset: NodeChangeset<FlowNode>) => {
    const changes = changeset.toArray()
    const picks = changes.filter((each) => each.type === 'select')
    if (picks.length > 0) {
      setPicked((now) => {
        const nodes = new Set(now.nodes)
        const arrows = new Set(now.arrows)
        for (const each of picks) {
          const anchor = anchorOf(each.id)
          const into = anchor === null ? nodes : arrows
          const id = anchor === null ? each.id : anchor.arrow
          if (each.selected) into.add(id)
          else into.delete(id)
        }
        return { nodes, arrows }
      })
    }
    const moves = changes.filter(
      (each) =>
        (each.type === 'position' && each.position !== undefined) ||
        (each.type === 'dimensions' && each.resizing === true && each.dimensions !== undefined),
    )
    if (moves.length === 0) return
    setShown((now) => {
      const next = new Map(now)
      for (const each of moves) {
        const object = byId.get(each.id)
        const anchor = anchorOf(each.id)
        const base =
          next.get(each.id) ??
          (object !== undefined
            ? { x: object.x, y: object.y, width: object.width, height: object.height }
            : anchor !== null
              ? { x: 0, y: 0, width: ANCHOR * 2, height: ANCHOR * 2 }
              : null)
        if (base === null) continue
        if (each.type === 'position' && each.position !== undefined) {
          let { x, y } = each.position
          const start = dragStart.current?.get(each.id)
          if (each.dragging === true && start !== undefined && shift.current) {
            // Shift keeps a drag on one axis: the one it went furthest along.
            if (Math.abs(x - start.x) >= Math.abs(y - start.y)) y = start.y
            else x = start.x
          }
          next.set(each.id, { ...base, x, y })
        } else if (each.type === 'dimensions' && each.dimensions !== undefined) {
          next.set(each.id, {
            ...base,
            width: each.dimensions.width,
            height: each.dimensions.height,
          })
        }
      }
      return next
    })
  }

  const onEdgesChange = (changeset: EdgeChangeset<ConnectorEdge>) => {
    const picks = changeset.toArray().filter((each) => each.type === 'select')
    if (picks.length === 0) return
    setPicked((now) => {
      const arrows = new Set(now.arrows)
      for (const each of picks) {
        if (each.selected) arrows.add(each.id)
        else arrows.delete(each.id)
      }
      return { nodes: now.nodes, arrows }
    })
  }

  const dragEnded = (locked: boolean, moved: FlowNode[]) => {
    const start = dragStart.current
    dragStart.current = null
    const geometry = new Map<string, Geometry>()
    let next = current()
    for (const node of moved) {
      let { x, y } = node.position
      const from = start?.get(node.id)
      if (locked && from !== undefined) {
        if (Math.abs(x - from.x) >= Math.abs(y - from.y)) y = from.y
        else x = from.x
      }
      const anchor = anchorOf(node.id)
      if (anchor !== null)
        next = setLooseEnd(next, anchor.arrow, anchor.end, { x: x + ANCHOR, y: y + ANCHOR })
      else geometry.set(node.id, { x, y })
    }
    if (geometry.size > 0) next = setGeometry(next, geometry)
    commit(next)
    setShown(new Map())
  }

  const onConnectEnd = (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
    if (readOnly || state.fromNode === null) return
    const fromId = state.fromNode.id
    if (anchorOf(fromId) !== null) return
    const side = (state.fromHandle.id ?? undefined) as BoardSide | undefined
    const from = { node: fromId, ...(side === undefined ? {} : { side }) }
    let toId = state.toNode?.id ?? null
    let toSide = (state.toHandle?.id ?? null) as BoardSide | null
    if (toId === null) {
      // Let go over an object, away from its points: that object, on the side that faces the arrow.
      const touch = 'changedTouches' in event ? event.changedTouches[0] : undefined
      const x = touch?.clientX ?? (event as MouseEvent).clientX
      const y = touch?.clientY ?? (event as MouseEvent).clientY
      const hit = document.elementFromPoint(x, y)?.closest('.react-flow__node[data-id]')
      const id = hit?.getAttribute('data-id') ?? null
      if (id !== null && anchorOf(id) === null) {
        toId = id
        toSide = null
      }
    }
    if (toId !== null && anchorOf(toId) !== null) return
    if (toId === fromId) return
    let made: string | null
    if (toId !== null) {
      const target = byId.get(toId)
      const source = byId.get(fromId)
      if (target === undefined || source === undefined) return
      made = link(from, { node: toId, side: toSide ?? facing(target, sidePoint(source, side)) })
    } else {
      const point = state.to
      const start = state.from
      if (Math.hypot(point.x - start.x, point.y - start.y) < MIN_LOOSE) return
      made = link(from, { x: point.x, y: point.y })
    }
    if (made !== null) setPicked(only({ arrows: [made] }))
  }

  const onMoveEnd = (_event: unknown, view: Viewport) => {
    if (services.cameras === null || path === null) return
    services.cameras.update((now) => withCamera(now, path, view, Date.now()))
  }

  // ---- what the objects ask --------------------------------------------------------------------

  const actions: CanvasActions & LabelActions = {
    typeText: (id, value, height) => {
      commit(setText(current(), id, value, height), `text:${id}`)
    },
    endEditing: (id, how) => {
      setEditing((now) => (now?.id === id && now.kind === 'text' ? null : now))
      if (how === 'keyboard') focusSoon(id)
    },
    resized: (id, box) => {
      commit(setGeometry(current(), new Map([[id, box]])))
      setShown(new Map())
    },
    openNote,
    setLabel: (id, value) => {
      commit(setArrowStyle(current(), [id], { label: value }), `label:${id}`)
    },
    endLabel: (id, how) => {
      setEditing((now) => (now?.id === id && now.kind === 'label' ? null : now))
      if (how === 'keyboard') focusSoon(id)
    },
  }
  const latestActions = useRef(actions)
  useLayoutEffect(() => {
    latestActions.current = actions
  })
  const [stableActions] = useState<CanvasActions & LabelActions>(() => ({
    typeText: (...args) => {
      latestActions.current.typeText(...args)
    },
    endEditing: (...args) => {
      latestActions.current.endEditing(...args)
    },
    resized: (...args) => {
      latestActions.current.resized(...args)
    },
    openNote: (...args) => {
      latestActions.current.openNote(...args)
    },
    setLabel: (...args) => {
      latestActions.current.setLabel(...args)
    },
    endLabel: (...args) => {
      latestActions.current.endLabel(...args)
    },
  }))

  // ---- an object shown from elsewhere (the list) -------------------------------------------------

  const latestShow = useRef(showObject)
  useLayoutEffect(() => {
    latestShow.current = showObject
  })
  const opened = useRef(false)
  const askedId = focusObject?.id
  const askedSeq = focusObject?.seq
  useEffect(() => {
    if (askedId === undefined) return
    const first = !opened.current
    // From the next frame, and again while React Flow has not measured the view yet (a second or
    // so at most): the object is shown once.
    let frames = 0
    let handle = requestAnimationFrame(function attempt() {
      if (latestShow.current(askedId, first) || ++frames > 60) return
      handle = requestAnimationFrame(attempt)
    })
    return () => {
      cancelAnimationFrame(handle)
    }
  }, [askedId, askedSeq])
  useEffect(() => {
    opened.current = true
  }, [])

  // ---- properties ------------------------------------------------------------------------------

  const selectedNodes = board.nodes.filter((node) => selection.nodes.has(node.id))
  const selectedArrows = arrowsOf(board).filter((arrow) => selection.arrows.has(arrow.id))
  const single =
    selectedNodes.length === 1 && selectedArrows.length === 0 ? selectedNodes[0] : undefined
  const style = (change: ArrowStyle) => {
    commit(setArrowStyle(current(), selection.arrows, change))
  }
  const showProperties =
    !readOnly &&
    tool === 'select' &&
    editing === null &&
    selectedNodes.length + selectedArrows.length > 0

  const editable = !readOnly && tool === 'select'

  return (
    <CanvasActionsContext value={stableActions}>
      <LabelActionsContext value={stableActions}>
        <Toolbar
          tool={tool}
          readOnly={readOnly}
          apple={services.apple}
          canUndo={undoable.undo}
          canRedo={undoable.redo}
          onTool={chooseTool}
          onCreate={(kind) => {
            create(kind)
          }}
          onUndo={() => {
            step('undo')
          }}
          onRedo={() => {
            step('redo')
          }}
        />
        {showProperties ? (
          <Properties
            nodes={selectedNodes}
            arrows={selectedArrows}
            links={single?.type === 'text' ? textLinks(single.text) : []}
            onColor={(color: BoardColor | undefined) => {
              commit(setColor(current(), selection.nodes, selection.arrows, color))
            }}
            onSize={(size) => {
              commit(setSize(current(), selection.nodes, size))
            }}
            onShape={(shape) => {
              commit(setShape(current(), selection.nodes, shape))
            }}
            onRoute={(route) => {
              style({ route })
            }}
            onEnds={(ends) => {
              style({ ends })
            }}
            onDash={(dash) => {
              style({ dash })
            }}
            onLock={(lock) => {
              commit(setLocked(current(), selection.nodes, lock))
              say(lock ? text.said.locked : text.said.unlocked)
            }}
            onDuplicate={() => {
              run({ kind: 'duplicate' })
            }}
            onFront={() => {
              run({ kind: 'front' })
            }}
            onBack={() => {
              run({ kind: 'back' })
            }}
            onRemove={remove}
            {...(single !== undefined && (single.type === 'file' || single.type === 'link')
              ? {
                  onOpen: () => {
                    openObject(single)
                  },
                }
              : {})}
            onOpenLink={openLink}
          />
        ) : null}
        <ReactFlow
          ref={surface}
          className="bc-flow"
          data-tool={tool}
          tabIndex={0}
          aria-label={label}
          aria-roledescription={text.surface}
          aria-describedby={hintId}
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={(_event, _node, moving) => {
            dragStart.current = new Map(moving.map((node) => [node.id, { ...node.position }]))
          }}
          onNodeDragStop={(event, _node, moved) => {
            dragEnded(event.shiftKey, moved)
          }}
          onSelectionDragStart={(_event, moving) => {
            dragStart.current = new Map(moving.map((node) => [node.id, { ...node.position }]))
          }}
          onSelectionDragStop={(event, moved) => {
            dragEnded(event.shiftKey, moved)
          }}
          onNodeClick={(_event, node) => {
            if (tool !== 'arrow' || readOnly || anchorOf(node.id) !== null) return
            if (linkFrom === null) {
              setLinkFrom(node.id)
              setPicked(only({ nodes: [node.id] }))
              say(text.said.linkTo)
              return
            }
            const from = byId.get(linkFrom)
            const to = byId.get(node.id)
            if (from !== undefined && to !== undefined && from.id !== to.id) {
              const made = link(
                { node: from.id, side: facing(from, centerOf(to)) },
                { node: to.id, side: facing(to, centerOf(from)) },
              )
              if (made !== null) setPicked(only({ arrows: [made] }))
            }
            setLinkFrom(null)
          }}
          onNodeDoubleClick={(_event, node) => {
            const object = byId.get(node.id)
            if (object === undefined || tool === 'hand') return
            if (object.type === 'text') startEditing(object.id)
            else openObject(object)
          }}
          onEdgeDoubleClick={(_event, edge) => {
            if (readOnly || tool === 'hand') return
            setPicked(only({ arrows: [edge.id] }))
            setEditing({ id: edge.id, kind: 'label' })
          }}
          onPaneClick={(event) => {
            setEditing(null)
            if (tool !== 'arrow' || linkFrom === null) return
            const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
            const from = byId.get(linkFrom)
            setLinkFrom(null)
            if (from === undefined) return
            const made = link({ node: from.id, side: facing(from, point) }, point)
            if (made !== null) setPicked(only({ arrows: [made] }))
          }}
          onDoubleClick={(event: ReactMouseEvent) => {
            const target = event.target as Element
            if (readOnly || tool === 'hand' || !target.classList.contains('react-flow__pane'))
              return
            const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
            create('sticky', { x: at.x, y: at.y })
          }}
          onPointerDownCapture={(event) => {
            shift.current = event.shiftKey
            // A press on the board gives it the keyboard (React Flow keeps the focus where it was).
            const target = event.target as Element
            if (isTypingTarget(target) || target.closest('a, button') !== null) return
            const root = surface.current
            if (root !== null && !root.contains(document.activeElement))
              root.focus({ preventScroll: true })
            else if (
              editing !== null &&
              root !== null &&
              !target.closest('.bc-editor, .bc-label-editor')
            ) {
              root.focus({ preventScroll: true })
            }
          }}
          onPointerMove={(event) => {
            shift.current = event.shiftKey
            pointer.current = { x: event.clientX, y: event.clientY }
          }}
          onKeyDown={onKeyDown}
          onCopy={onCopy}
          onCut={onCopy}
          onPaste={onPaste}
          onConnectEnd={onConnectEnd}
          onMoveEnd={onMoveEnd}
          connectionMode={ConnectionMode.Loose}
          connectOnClick={false}
          connectionLineStyle={CONNECTION_LINE}
          {...(opening === null
            ? { fitView: true, fitViewOptions: FIT }
            : { defaultViewport: opening })}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          nodesDraggable={editable}
          nodesConnectable={editable}
          elementsSelectable={tool !== 'hand'}
          nodesFocusable={false}
          edgesFocusable={false}
          disableKeyboardA11y
          elevateNodesOnSelect={false}
          elevateEdgesOnSelect={false}
          panOnDrag={tool === 'select' ? [0, 1] : true}
          panActivationKeyCode="Space"
          selectionKeyCode="Shift"
          multiSelectionKeyCode={['Shift', services.apple ? 'Meta' : 'Control']}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          ariaLabelConfig={ARIA}
          proOptions={PRO}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.6} className="bc-dots" />
          <CameraButtons />
        </ReactFlow>
        <p id={hintId} hidden>
          {text.hint}
        </p>
        <div className="ui-visually-hidden" aria-live="polite" aria-atomic="true">
          {said.message}
          {said.count % 2 === 0 ? '' : ' '}
        </div>
        {tool === 'arrow' ? (
          <p className="bc-tip" aria-hidden="true">
            {linkFrom === null ? text.said.linkPick : text.said.linkTo}
          </p>
        ) : null}
      </LabelActionsContext>
    </CanvasActionsContext>
  )
}
