import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { firstNode, neighbours, towards, type GraphModel } from './model'
import { graphStrings as text } from './strings'
import { GraphView } from './view'

// The drawing of the graph, and the keyboard on it: Tab reaches the canvas, the arrows go from a
// note to the neighbour that lies that way, Enter opens it, + and − zoom, 0 fits it to the screen.
// What the keyboard reaches is said in a live region (the canvas itself has no text).

export interface GraphCanvasHandle {
  /** Draws these positions (x, y pairs): the layout's frames. */
  positions(xy: Float32Array): void
  zoomBy(factor: number): void
  fit(): void
  /** Fits once a fresh layout has settled, unless the person moved the camera meanwhile. */
  settled(): void
  /** The canvas and its view, for the measures and the tests. */
  view(): GraphView | null
}

export interface GraphCanvasProps {
  model: GraphModel
  matches: Uint8Array | null
  label: string
  describedBy: string
  open: (node: number, beside: boolean) => void
  drag: (node: number, x: number, y: number, end: boolean) => void
  announce: (message: string) => void
}

export const GraphCanvas = forwardRef<GraphCanvasHandle, GraphCanvasProps>(function GraphCanvas(
  { model, matches, label, describedBy, open, drag, announce },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<GraphView | null>(null)
  const [focused, setFocused] = useState(-1)
  const moved = useRef(false)
  // The latest props, for the view's events (made once with the canvas).
  const latest = useRef({ open, drag })
  latest.current = { open, drag }

  useEffect(() => {
    const element = canvas.current
    if (element === null) return
    const made = new GraphView(element, {
      open: (node, { beside }) => {
        latest.current.open(node, beside)
      },
      hover: () => undefined,
      drag: (node, x, y, end) => {
        latest.current.drag(node, x, y, end)
      },
      background: () => {
        setFocused(-1)
      },
    })
    view.current = made
    const touched = () => {
      moved.current = true
    }
    element.addEventListener('wheel', touched, { passive: true })
    element.addEventListener('pointerdown', touched)
    return () => {
      element.removeEventListener('wheel', touched)
      element.removeEventListener('pointerdown', touched)
      made.destroy()
      view.current = null
    }
  }, [])

  useEffect(() => {
    view.current?.setModel(model, new Float32Array())
    moved.current = false
    setFocused(-1)
  }, [model])

  useEffect(() => {
    view.current?.setMatches(matches)
  }, [matches])

  useEffect(() => {
    view.current?.setFocus(focused)
  }, [focused])

  useImperativeHandle(
    ref,
    () => ({
      positions: (xy) => view.current?.setPositions(xy),
      zoomBy: (factor) => {
        moved.current = true
        view.current?.zoomBy(factor)
      },
      fit: () => view.current?.fit(),
      settled: () => {
        if (!moved.current) view.current?.fit()
      },
      view: () => view.current,
    }),
    [],
  )

  const say = (node: number) => {
    const near = [...neighbours(model, node)].map((other) => model.labels[other] ?? '')
    announce(text.focusNode(model.labels[node] ?? '', model.degree[node] ?? 0, near))
  }

  const goTo = (node: number) => {
    setFocused(node)
    if (node !== -1) say(node)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const current = view.current
    if (current === null || event.altKey) return
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const arrow = arrows[event.key]
    if (arrow !== undefined && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      if (focused === -1) {
        goTo(firstNode(model))
        return
      }
      const next = towards(model, current.positions(), focused, arrow[0], arrow[1])
      if (next === -1) announce(text.noNeighbour)
      else goTo(next)
      return
    }
    if (event.metaKey || event.ctrlKey) {
      if (event.key === 'Enter' && focused !== -1) {
        event.preventDefault()
        open(focused, true)
      }
      return
    }
    switch (event.key) {
      case 'Enter':
      case ' ':
        if (focused === -1) return
        event.preventDefault()
        open(focused, event.shiftKey)
        return
      case 'Home':
        event.preventDefault()
        goTo(firstNode(model))
        return
      case '+':
      case '=':
        event.preventDefault()
        moved.current = true
        current.zoomBy(1.25)
        return
      case '-':
      case '_':
        event.preventDefault()
        moved.current = true
        current.zoomBy(0.8)
        return
      case '0':
        event.preventDefault()
        current.fit()
        return
      case 'Escape':
        if (focused === -1) return
        event.preventDefault()
        event.stopPropagation()
        setFocused(-1)
        return
    }
  }

  return (
    <canvas
      ref={canvas}
      className="gr-canvas"
      tabIndex={0}
      role="application"
      aria-roledescription={text.canvasRole}
      aria-label={label}
      aria-describedby={describedBy}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        // Reached by the keyboard: start on a note, and say which.
        if (focused === -1 && event.currentTarget.matches(':focus-visible')) {
          goTo(firstNode(model))
        }
      }}
      onBlur={() => {
        setFocused(-1)
      }}
    />
  )
})
