import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react'
import { createContext, memo, useContext, useLayoutEffect, useRef, useState } from 'react'
import { boardsStrings } from '@/features/boards/strings'
import type { ConnectorEdge } from './flow'

// An arrow of the board: straight, curved or in elbows, solid or dashed, with an arrowhead at
// none, one or both ends, and a label in the middle. Its label is edited in place (double-click,
// or Enter on the arrow), in a field over the arrow; the label is part of the arrow's file.

const text = boardsStrings.board

export interface LabelActions {
  setLabel: (id: string, label: string) => void
  endLabel: (id: string, how: 'keyboard' | 'blur') => void
}

export const LabelActionsContext = createContext<LabelActions>({
  setLabel: () => undefined,
  endLabel: () => undefined,
})

function LabelEditor({ id, label, x, y }: { id: string; label: string; x: number; y: number }) {
  const actions = useContext(LabelActionsContext)
  const [value, setValue] = useState(label)
  const field = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    field.current?.focus({ preventScroll: true })
    field.current?.select()
  }, [])
  return (
    <EdgeLabelRenderer>
      <input
        ref={field}
        className="bc-label-editor nodrag nopan"
        style={{ transform: `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px)` }}
        aria-label={text.arrowLabel}
        value={value}
        size={Math.max(8, value.length + 1)}
        maxLength={500}
        onChange={(event) => {
          setValue(event.currentTarget.value)
          actions.setLabel(id, event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' || event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            actions.endLabel(id, 'keyboard')
          }
        }}
        onBlur={() => {
          if (document.hasFocus()) actions.endLabel(id, 'blur')
        }}
      />
    </EdgeLabelRenderer>
  )
}

export const Connector = memo(function Connector(props: EdgeProps<ConnectorEdge>) {
  const { id, data, markerEnd, markerStart, selected } = props
  const route = data?.route ?? 'curve'
  const at = {
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    targetX: props.targetX,
    targetY: props.targetY,
    sourcePosition: props.sourcePosition,
    targetPosition: props.targetPosition,
  }
  const [path, labelX, labelY] =
    route === 'straight'
      ? getStraightPath(at)
      : route === 'elbow'
        ? getSmoothStepPath({ ...at, borderRadius: 10 })
        : getBezierPath(at)
  const color = selected === true ? 'var(--accent)' : (data?.color ?? 'var(--muted)')
  const label = data?.label ?? ''
  const editing = data?.editing === true
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        {...(markerEnd === undefined ? {} : { markerEnd })}
        {...(markerStart === undefined ? {} : { markerStart })}
        interactionWidth={18}
        style={{
          stroke: color,
          strokeWidth: selected === true ? 2.5 : 2,
          ...(data?.dash === true ? { strokeDasharray: '7 6' } : {}),
        }}
        {...(label === '' || editing
          ? {}
          : {
              label,
              labelX,
              labelY,
              labelShowBg: true,
              labelBgPadding: [6, 3] as [number, number],
              labelBgBorderRadius: 4,
            })}
      />
      {editing ? <LabelEditor id={id} label={label} x={labelX} y={labelY} /> : null}
    </>
  )
})
