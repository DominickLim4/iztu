import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { strings } from '@/app/strings'
import {
  SIDEBAR_WIDTH_MIN,
  SIDEBAR_WIDTH_STEP,
  SIDEBAR_WIDTH_STEP_LARGE,
  clampSidebarWidth,
  sidebarWidthMax,
  type SidebarWidthState,
} from './sidebar-prefs'

/** While the edge is dragged, the width shown (before it is saved) goes in this property. */
export const DRAG_PROPERTY = '--sidebar-drag'

interface Drag {
  pointer: number
  startX: number
  startWidth: number
  /** The width shown now; null until the pointer moved. */
  width: number | null
}

/**
 * The sidebar's right edge, which drags to change its width (a window splitter): Left and Right
 * move it a little, with Shift a little more, Home and End go to the narrowest and the widest, and
 * a double click goes back to the default. Dragging shows the width as the pointer moves (on the
 * shell, without a render) and saves it when let go; the keyboard saves each step, then shows it.
 */
export function SidebarEdge({
  state,
  shell,
  sidebar,
  controls,
}: {
  state: SidebarWidthState
  /** The element whose `--sidebar-drag` the drag sets, and that says it is being dragged. */
  shell: RefObject<HTMLElement | null>
  /** The sidebar, measured for the width shown (the default one changes with the text's size). */
  sidebar: RefObject<HTMLElement | null>
  /** The sidebar's id. */
  controls: string
}) {
  const chosen = useSyncExternalStore(state.subscribe, state.getSnapshot, state.getSnapshot)
  const [shown, setShown] = useState<number | null>(null)
  const [max, setMax] = useState(() => sidebarWidthMax(window.innerWidth))
  const drag = useRef<Drag | null>(null)
  /** Bumped by every drag, so the end of an older one does not undo a newer one's width. */
  const drags = useRef(0)

  useEffect(() => {
    const element = sidebar.current
    if (element === null) return
    const measure = () => {
      setShown(Math.round(element.getBoundingClientRect().width))
      setMax(sidebarWidthMax(window.innerWidth))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [sidebar])

  // Gone mid-drag (the sidebar collapsed by its shortcut, the mode changed): the drag ends here.
  useEffect(
    () => () => {
      const element = shell.current
      element?.style.removeProperty(DRAG_PROPERTY)
      element?.removeAttribute('data-sidebar-resizing')
    },
    [shell],
  )

  const now = Math.min(Math.max(shown ?? chosen ?? SIDEBAR_WIDTH_MIN, SIDEBAR_WIDTH_MIN), max)

  const release = (which: number) => {
    if (which !== drags.current) return
    const element = shell.current
    element?.style.removeProperty(DRAG_PROPERTY)
    element?.removeAttribute('data-sidebar-resizing')
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (current?.pointer !== event.pointerId) return
    drag.current = null
    const which = drags.current
    if (current.width === null) {
      release(which)
      return
    }
    // The dragged width stays on screen while it is saved, then the saved one takes over.
    void state.setWidth(current.width).then(() => {
      release(which)
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = state.wanted() ?? now
    const step = event.shiftKey ? SIDEBAR_WIDTH_STEP_LARGE : SIDEBAR_WIDTH_STEP
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = from - step
        break
      case 'ArrowRight':
        next = from + step
        break
      case 'Home':
        next = SIDEBAR_WIDTH_MIN
        break
      case 'End':
        next = max
        break
      default:
        return
    }
    event.preventDefault()
    void state.setWidth(clampSidebarWidth(next, window.innerWidth))
  }

  return (
    // A focusable separator: the window splitter of WAI-ARIA, an interactive widget.
    <div
      role="separator"
      tabIndex={0}
      className="app-sidebar-edge app-desktop-only"
      aria-orientation="vertical"
      aria-label={strings.shell.sidebarWidth}
      aria-controls={controls}
      aria-valuemin={SIDEBAR_WIDTH_MIN}
      aria-valuemax={max}
      aria-valuenow={now}
      aria-valuetext={strings.shell.sidebarWidthValue(now)}
      title={strings.shell.sidebarWidthHint}
      onKeyDown={onKeyDown}
      onDoubleClick={() => {
        void state.setWidth(null)
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return
        const element = sidebar.current
        if (element === null) return
        // No text selection and no focus ring from the press; the keyboard still reaches it by Tab.
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drags.current++
        drag.current = {
          pointer: event.pointerId,
          startX: event.clientX,
          startWidth: element.getBoundingClientRect().width,
          width: null,
        }
        shell.current?.setAttribute('data-sidebar-resizing', '')
      }}
      onPointerMove={(event) => {
        const current = drag.current
        if (current?.pointer !== event.pointerId) return
        const width = clampSidebarWidth(
          current.startWidth + event.clientX - current.startX,
          window.innerWidth,
        )
        if (width === current.width) return
        current.width = width
        shell.current?.style.setProperty(DRAG_PROPERTY, `${String(width)}px`)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  )
}
