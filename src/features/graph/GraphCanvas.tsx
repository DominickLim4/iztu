import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import type { VaultPath } from '@/platform/types'
import { firstNode, neighbours, towards, type GraphModel } from './model'
import { NodeCard, type NodeDetails } from './NodeCard'
import { graphStrings as text } from './strings'
import { GraphView } from './view'

// The drawing of the graph, the note chosen on it and the keyboard: Tab reaches the canvas on a
// note, the arrows go from a note to the neighbour that lies that way on the screen, Enter opens
// it, Tab goes on to its card, Esc lets it go, + and − zoom, 0 fits the sphere to the screen. A
// click chooses a note; a double click (or Shift, Ctrl or ⌘ with the click) opens it. The note
// chosen gets a small label beside its point and the card beside the label, both of the page, set
// where the point is drawn at each frame. What the keyboard reaches is also said in a live region.

export type { NodeDetails } from './NodeCard'

export interface GraphCanvasHandle {
  /** Draws these positions (x, y, z triples): the layout's frames. */
  positions(xyz: Float32Array): void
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
  announce: (message: string) => void
  /** What the card says of a note beyond the graph; null when nothing more can be read. */
  describe: (node: number) => Promise<NodeDetails | null>
  /** The sphere's slow turn when left alone (on unless a test turns it off). */
  spin?: boolean
}

/** The label of the chosen note, from its point (CSS px); the card beside it, past the label. */
const TAG_OFFSET = { x: -14, y: 10 }
const CARD_GAP = { x: 56, y: 18 }
const EDGE = 12
/** Under this width the card docks at the bottom of the drawing. */
const NARROW = 640
/**
 * For this long after it opens or changes note (ms), the card lets the pointer through: the
 * second press of a double click lands on the drawing, where the card has just come up.
 */
const CARD_SETTLE_MS = 600

export const GraphCanvas = forwardRef<GraphCanvasHandle, GraphCanvasProps>(function GraphCanvas(
  { model, matches, label, describedBy, open, announce, describe, spin = true },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tag = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const cardHeading = useRef<HTMLHeadingElement>(null)
  const view = useRef<GraphView | null>(null)
  // The note chosen belongs to the model it was chosen in: another model (another filter, another
  // local graph) has none chosen, from its first paint.
  const [choice, setChoice] = useState<{ model: GraphModel; node: number } | null>(null)
  const selected =
    choice !== null && choice.model === model && choice.node < model.n ? choice.node : -1
  // What the card says is kept by path: it never shows what was read of another note.
  const [details, setDetails] = useState<{ path: VaultPath; value: NodeDetails | null } | null>(
    null,
  )
  const chosen = useRef(-1)
  chosen.current = selected
  /** The card's height while its note's details are read, so that it does not jump. */
  const cardHeight = useRef(0)
  const moved = useRef(false)
  // The latest props, for the view's events (made once with the canvas).
  const latest = useRef({ open, model, announce })
  latest.current = { open, model, announce }

  const setSelected = useCallback((node: number) => {
    setChoice(node === -1 ? null : { model: latest.current.model, node })
  }, [])

  /** Sets the label and the card where the chosen note is drawn now. */
  const place = useCallback(() => {
    const node = chosen.current
    const current = view.current
    const element = canvas.current
    if (node === -1 || current === null || element === null) return
    const at = current.screenOf(node)
    if (at === null) return
    // The card waits where the note is going; only the label follows the point on its way.
    const rest = current.destination(node) ?? at
    const width = element.clientWidth
    const height = element.clientHeight
    const labelBox = tag.current
    if (labelBox !== null) {
      labelBox.style.transform = `translate(${String(Math.round(at.x + TAG_OFFSET.x))}px, ${String(Math.round(at.y + TAG_OFFSET.y))}px)`
    }
    const box = card.current
    if (box === null) return
    const docked = width < NARROW
    if (box.hasAttribute('data-docked') !== docked) box.toggleAttribute('data-docked', docked)
    if (docked) {
      box.style.transform = ''
      return
    }
    const cardWidth = box.offsetWidth
    const cardHeight = box.offsetHeight
    let left = rest.x + CARD_GAP.x
    // No room on the right: on the left of the note.
    if (left + cardWidth > width - EDGE) left = rest.x - CARD_GAP.x - cardWidth
    left = Math.max(EDGE, Math.min(width - EDGE - cardWidth, left))
    const top = Math.max(EDGE, Math.min(height - EDGE - cardHeight, rest.y + CARD_GAP.y))
    box.style.transform = `translate(${String(Math.round(left))}px, ${String(Math.round(top))}px)`
  }, [])

  const say = useCallback((node: number) => {
    const { model: shown, announce: speak } = latest.current
    const near = [...neighbours(shown, node)].map((other) => shown.labels[other] ?? '')
    speak(text.focusNode(shown.labels[node] ?? '', shown.degree[node] ?? 0, near))
  }, [])

  const goTo = useCallback(
    (node: number) => {
      setSelected(node)
      if (node !== -1) say(node)
    },
    [say, setSelected],
  )

  useEffect(() => {
    const element = canvas.current
    if (element === null) return
    const made = new GraphView(element, {
      pick: (node, { beside }) => {
        if (beside) latest.current.open(node, true)
        else goTo(node)
      },
      open: (node) => {
        latest.current.open(node, false)
      },
      hover: () => undefined,
      background: () => {
        setSelected(-1)
      },
      frame: place,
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
  }, [goTo, place, setSelected])

  useEffect(() => {
    view.current?.setSpin(spin)
  }, [spin])

  useEffect(() => {
    view.current?.setModel(model, new Float32Array())
    moved.current = false
  }, [model])

  useEffect(() => {
    view.current?.setMatches(matches)
  }, [matches])

  useEffect(() => {
    view.current?.setSelected(selected)
    const path = selected === -1 ? undefined : model.paths[selected]
    if (path === undefined) return
    let current = true
    describe(selected).then(
      (value) => {
        if (current) setDetails({ path, value })
      },
      () => {
        if (current) setDetails({ path, value: null })
      },
    )
    return () => {
      current = false
    }
  }, [selected, describe, model])

  useEffect(() => {
    const box = card.current
    if (selected === -1 || box === null) return
    box.setAttribute('data-settling', '')
    const timer = setTimeout(() => {
      box.removeAttribute('data-settling')
    }, CARD_SETTLE_MS)
    return () => {
      clearTimeout(timer)
      box.removeAttribute('data-settling')
    }
  }, [selected])

  const selectedPath = selected === -1 ? undefined : model.paths[selected]
  const reading = selectedPath !== undefined && details?.path !== selectedPath

  // The label and the card are where the note is from their first paint, not a frame later; while
  // the next note's details are read, the card keeps the height it had.
  useLayoutEffect(() => {
    const box = card.current
    if (box === null) {
      cardHeight.current = 0
    } else if (reading && cardHeight.current > 0) {
      box.style.minHeight = `${String(cardHeight.current)}px`
    } else {
      box.style.minHeight = ''
      cardHeight.current = box.offsetHeight
    }
    place()
  })

  useImperativeHandle(
    ref,
    () => ({
      positions: (xyz) => view.current?.setPositions(xyz),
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

  const close = () => {
    setSelected(-1)
    canvas.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const current = view.current
    if (current === null || event.altKey) return
    current.touch()
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const arrow = arrows[event.key]
    if (arrow !== undefined && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      if (selected === -1) {
        goTo(firstNode(model))
        return
      }
      const next = towards(model, current.screenPositions(), selected, arrow[0], arrow[1])
      if (next === -1) announce(text.noNeighbour)
      else goTo(next)
      return
    }
    if (event.metaKey || event.ctrlKey) {
      if (event.key === 'Enter' && selected !== -1) {
        event.preventDefault()
        open(selected, true)
      }
      return
    }
    switch (event.key) {
      case 'Enter':
      case ' ':
        if (selected === -1) return
        event.preventDefault()
        open(selected, event.shiftKey)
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
        if (selected === -1) return
        event.preventDefault()
        event.stopPropagation()
        setSelected(-1)
        return
    }
  }

  const shownDetails = !reading && details !== null ? details.value : null
  return (
    <>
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
          if (selected === -1 && event.currentTarget.matches(':focus-visible')) {
            goTo(firstNode(model))
          }
        }}
      />
      {selected === -1 || selected >= model.n ? null : (
        <>
          <div ref={tag} className="gr-tag" aria-hidden="true">
            <span>{model.labels[selected] ?? ''}</span>
          </div>
          <NodeCard
            ref={card}
            model={model}
            node={selected}
            details={shownDetails}
            headingRef={cardHeading}
            open={() => {
              open(selected, false)
            }}
            close={close}
            pick={(node) => {
              goTo(node)
              cardHeading.current?.focus()
            }}
          />
        </>
      )}
    </>
  )
})
