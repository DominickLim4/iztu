import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type AriaLabelConfig,
  type Edge,
  type EdgeMarker,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import { FileText, Image, Link2, Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { Fragment, memo, useMemo, type CSSProperties } from 'react'
import { IconButton } from '@/ui'
import { reducedMotion } from '@/ui/motion'
import type { Board, BoardColor, BoardNode, BoardSide } from '@/vault/board-format'
import { boardsStrings } from '@/features/boards/strings'
import '@xyflow/react/dist/base.css'
import './board-canvas.css'

const text = boardsStrings.board

// The board's canvas: React Flow draws the board's objects (sticky notes, text, notes and other
// files, links, frames) and the arrows between them, with a camera to drag and zoom. For now it only
// draws: editing (selecting, moving, creating, connecting) comes with T-Q1-3, which fills this
// component in behind the same props. Loaded with React Flow, on demand, when a board is shown.

export interface BoardCanvasProps {
  board: Board
  /** Uma mudança feita pela pessoa (já aplicada ao quadro devolvido). */
  change(next: Board): void
  readOnly: boolean
  label: string
}

type ObjectNode = Node<{ object: BoardNode }, 'object'>

/** JSON Canvas' preset colours (1 red … 6 purple), as the theme's named hues. */
const PRESET: Readonly<Record<string, string>> = {
  '1': 'var(--red)',
  '2': 'var(--orange)',
  '3': 'var(--yellow)',
  '4': 'var(--green)',
  '5': 'var(--teal)',
  '6': 'var(--purple)',
}

/** A colour of the file as CSS: a preset's hue, a hex colour as it is; null for none or junk. */
function colorOf(color: BoardColor | undefined): string | null {
  if (color === undefined) return null
  const preset = PRESET[color]
  if (preset !== undefined) return preset
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.test(color) ? color : null
}

const SIDES: readonly BoardSide[] = ['top', 'right', 'bottom', 'left']
const POSITION: Readonly<Record<BoardSide, Position>> = {
  top: Position.Top,
  right: Position.Right,
  bottom: Position.Bottom,
  left: Position.Left,
}

/** The side of `from` that faces `to`, for an arrow whose file names none (as Obsidian picks). */
function facing(from: BoardNode, to: BoardNode): BoardSide {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2)
  const dy = to.y + to.height / 2 - (from.y + from.height / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'bottom' : 'top'
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

const IMAGE = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp)$/iu

/** What a screen reader says of an object. */
function describe(object: BoardNode): string {
  switch (object.type) {
    case 'text':
      return object.text.trim() === '' ? text.objectEmpty : object.text.trim().slice(0, 200)
    case 'file':
      return text.objectFile(fileName(object.file))
    case 'link':
      return text.objectLink(object.url)
    case 'group':
      return text.objectGroup(object.label ?? '')
  }
}

function marker(color: string): EdgeMarker {
  return { type: MarkerType.ArrowClosed, color, width: 18, height: 18 }
}

/**
 * The board as React Flow draws it: one node per object, one edge per arrow whose ends exist.
 * Frames go behind everything else, as Obsidian draws them; otherwise the file's order (back to
 * front) is kept.
 */
function toFlow(board: Board): { nodes: ObjectNode[]; edges: Edge[] } {
  const byId = new Map(board.nodes.map((object) => [object.id, object]))
  const stacked = [
    ...board.nodes.filter((object) => object.type === 'group'),
    ...board.nodes.filter((object) => object.type !== 'group'),
  ]
  const nodes: ObjectNode[] = stacked.map((object) => ({
    id: object.id,
    type: 'object',
    position: { x: object.x, y: object.y },
    width: object.width,
    height: object.height,
    data: { object },
    draggable: false,
    selectable: false,
    connectable: false,
    ariaRole: 'group',
    ariaLabel: describe(object),
    domAttributes: { 'aria-roledescription': text.objectRole },
  }))
  const edges: Edge[] = []
  for (const arrow of board.edges) {
    const from = byId.get(arrow.fromNode)
    const to = byId.get(arrow.toNode)
    if (from === undefined || to === undefined) continue
    const color = colorOf(arrow.color) ?? 'var(--muted)'
    const route = arrow.iztu?.route
    edges.push({
      id: arrow.id,
      source: from.id,
      target: to.id,
      sourceHandle: `${arrow.fromSide ?? facing(from, to)}-out`,
      targetHandle: `${arrow.toSide ?? facing(to, from)}-in`,
      type: route === 'straight' ? 'straight' : route === 'elbow' ? 'smoothstep' : 'default',
      ...(arrow.label === undefined || arrow.label === '' ? {} : { label: arrow.label }),
      ...((arrow.toEnd ?? 'arrow') === 'arrow' ? { markerEnd: marker(color) } : {}),
      ...(arrow.fromEnd === 'arrow' ? { markerStart: marker(color) } : {}),
      style: {
        stroke: color,
        strokeWidth: 2,
        ...(arrow.iztu?.dash === true ? { strokeDasharray: '7 6' } : {}),
      },
      focusable: false,
      selectable: false,
      ariaRole: 'group',
      ariaLabel: text.arrow(describe(from), describe(to)),
      domAttributes: { 'aria-roledescription': text.arrowRole },
    })
  }
  return { nodes, edges }
}

/** One object of the board, drawn as its kind is. */
const BoardObject = memo(function BoardObject({ data }: NodeProps<ObjectNode>) {
  const { object } = data
  const color = colorOf(object.color)
  const style = color === null ? undefined : ({ '--bc-hue': color } as CSSProperties)
  return (
    <div
      className="bc-object"
      data-type={object.type}
      data-kind={object.type === 'text' ? (object.iztu?.kind ?? 'card') : undefined}
      data-colored={color === null ? undefined : ''}
      style={style}
    >
      {SIDES.map((side) => (
        <Fragment key={side}>
          <Handle
            id={`${side}-out`}
            type="source"
            position={POSITION[side]}
            isConnectable={false}
            className="bc-handle"
          />
          <Handle
            id={`${side}-in`}
            type="target"
            position={POSITION[side]}
            isConnectable={false}
            className="bc-handle"
          />
        </Fragment>
      ))}
      <ObjectBody object={object} />
    </div>
  )
})

function ObjectBody({ object }: { object: BoardNode }) {
  switch (object.type) {
    case 'text':
      return <div className="bc-text">{object.text}</div>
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
    case 'link':
      return (
        <div className="bc-card">
          <Link2 className="bc-card-icon" aria-hidden="true" />
          <span className="bc-card-title bc-url" translate="no">
            {object.url}
          </span>
        </div>
      )
    case 'group':
      return object.label === undefined || object.label === '' ? null : (
        <span className="bc-group-label">{object.label}</span>
      )
  }
}

const NODE_TYPES = { object: BoardObject }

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
const FIT = { padding: 0.15, maxZoom: 1 }

/** The camera's own buttons, at the bottom right, in the app's look. */
function Camera() {
  const flow = useReactFlow()
  // Under reduced motion the camera jumps: no glide.
  const duration = () => (reducedMotion() ? 0 : 200)
  return (
    <Panel position="bottom-right" className="bc-camera" role="group" aria-label={text.controls}>
      <IconButton
        label={text.zoomIn}
        icon={<ZoomIn />}
        onClick={() => void flow.zoomIn({ duration: duration() })}
      />
      <IconButton
        label={text.zoomOut}
        icon={<ZoomOut />}
        onClick={() => void flow.zoomOut({ duration: duration() })}
      />
      <IconButton
        label={text.fit}
        icon={<Maximize />}
        onClick={() => void flow.fitView({ ...FIT, duration: duration() })}
      />
    </Panel>
  )
}

export default function BoardCanvas({ board, label }: BoardCanvasProps) {
  const { nodes, edges } = useMemo(() => toFlow(board), [board])
  return (
    <div className="bc" role="region" aria-label={label}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          fitView
          fitViewOptions={FIT}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          nodesFocusable
          edgesFocusable={false}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
          ariaLabelConfig={ARIA}
          attributionPosition="bottom-left"
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.6} className="bc-dots" />
          <Camera />
        </ReactFlow>
      </ReactFlowProvider>
      {board.nodes.length === 0 ? (
        <p className="bc-empty" role="status">
          {text.empty}
        </p>
      ) : null}
    </div>
  )
}
