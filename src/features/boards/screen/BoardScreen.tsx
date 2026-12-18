import { Check, CircleAlert, CircleDot, LoaderCircle, ShieldAlert } from 'lucide-react'
import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react'
import type { LocalStore, VaultPath } from '@/platform/types'
import { Button, Notice, SegmentedControl, Spinner } from '@/ui'
import { clockTime } from '@/vault'
import { parseBoard, type Board, type BoardProblem } from '@/vault/board-format'
import type { BoardBuffer, BufferView } from '@/features/boards/buffer/board-buffer'
import { boardName } from '@/features/boards/places'
import type { BoardsRuntime, OpenResult } from '@/features/boards/runtime'
import { boardsStrings } from '@/features/boards/strings'
import { useBoardView, viewStrings, type BoardView } from './board-view'

const text = boardsStrings

/** How long "Mostrar no quadro" waits for the canvas (it may still be loading) to show the object. */
const SHOW_WAIT_MS = 10_000

// React Flow is most of the weight of a board: it loads when a board is first shown.
const loadCanvas = () => import('./BoardCanvas')
// The list, the board's other view, loads the first time it is chosen.
const loadList = () => import('./ListView').then((module) => ({ default: module.ListView }))

/**
 * The event a test dispatches on the board's screen to make a change as the person would (its
 * `detail`: the board's new text, as a `.canvas` file): the end-to-end tests prove saving and the
 * device copy with it while the canvas only draws. Editing on the canvas comes with T-Q1-3.
 */
export const TEST_CHANGE_EVENT = 'board-test-change'

export type Announce = (message: string, tone?: 'positive' | 'negative') => void

export interface BoardScreenProps {
  runtime: BoardsRuntime
  path: VaultPath
  headingRef: Ref<HTMLHeadingElement>
  /** The pane's own controls, at the end of the header. */
  chrome?: ReactNode
  /** The board's "⋯" menu (Renomear, Mover para…, Mover para a lixeira), before the pane's controls. */
  fileMenu?: ReactNode
  /** Shown in place of the title while the board is renamed. */
  renameField?: ReactNode
  /** F2 on the title: rename the board in place. */
  onRename?: () => void
  announce: Announce
  /** Shows another board here (the copy written when the file was gone or replaced). */
  onFollow: (path: VaultPath) => void
  /** The board is open in another pane: show it there. False when no pane shows it any more. */
  onShowElsewhere: (path: VaultPath) => boolean
  /** This device's store: the choice between the canvas and the list is kept there. */
  local: LocalStore
}

type Opening = { kind: 'loading' } | OpenResult

/** A board of the vault in a pane: its header, its save state and its canvas below. */
export function BoardScreen(props: BoardScreenProps) {
  const { runtime, path, headingRef, chrome, fileMenu, renameField, onRename } = props
  const [opening, setOpening] = useState<Opening>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [holder] = useState(() => Symbol('board screen'))

  useEffect(() => {
    let current = true
    runtime.open(path, holder).then(
      (result) => {
        if (!current) {
          if (result.kind === 'open') void runtime.release(path, holder)
          return
        }
        setOpening(result)
      },
      () => {
        if (current) setOpening({ kind: 'failed', reason: 'read' })
      },
    )
    return () => {
      current = false
      void runtime.release(path, holder)
    }
  }, [runtime, path, holder, attempt])

  const retry = () => {
    setOpening({ kind: 'loading' })
    setAttempt((value) => value + 1)
  }

  const head = (status: ReactNode = null, tools: ReactNode = null) => (
    <header className="board-head">
      {renameField ?? (
        <h1
          ref={headingRef}
          className="board-title"
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'F2' && onRename !== undefined) {
              event.preventDefault()
              onRename()
            }
          }}
        >
          {boardName(path)}
        </h1>
      )}
      {status}
      {tools === null ? null : <span className="board-tools">{tools}</span>}
      {fileMenu === undefined || fileMenu === null ? null : (
        <span className="board-menu">{fileMenu}</span>
      )}
      {chrome === undefined || chrome === null ? null : (
        <span className="board-chrome">{chrome}</span>
      )}
    </header>
  )

  switch (opening.kind) {
    case 'loading':
      return (
        <div className="board" aria-busy="true">
          {head()}
          <p className="board-wait" role="status">
            <Spinner size={14} label={null} />
            {text.board.loading}
          </p>
        </div>
      )
    case 'elsewhere':
      return (
        <div className="board">
          {head()}
          <div className="board-message">
            <p>{text.elsewhere.body}</p>
            <Button
              size="sm"
              onClick={() => {
                if (!props.onShowElsewhere(path)) retry()
              }}
            >
              {text.elsewhere.go}
            </Button>
          </div>
        </div>
      )
    case 'failed':
      return (
        <div className="board">
          {head()}
          <Unopened reason={opening.reason} onRetry={retry} />
        </div>
      )
    case 'open':
      return <OpenBoard {...props} buffer={opening.buffer} head={head} />
  }
}

/** A board that cannot be shown: why, and nothing that writes. */
function Unopened({
  reason,
  onRetry,
}: {
  reason: BoardProblem | 'not-found' | 'read'
  onRetry?: () => void
}) {
  const detail =
    reason === 'not-found'
      ? text.error.notFound
      : reason === 'read'
        ? text.error.read
        : text.error.problem(reason)
  return (
    <div className="board-message" role="alert">
      <Notice tone="negative" role="none" title={text.error.title}>
        <p>{detail}</p>
        <p>{text.error.keepsFile}</p>
      </Notice>
      {onRetry === undefined ? null : (
        <Button size="sm" onClick={onRetry}>
          {text.error.retry}
        </Button>
      )}
    </div>
  )
}

function SaveStatus({ view }: { view: BufferView }) {
  const { status } = view
  let label: string
  let tone: 'quiet' | 'busy' | 'attention' = 'quiet'
  let icon = <Check aria-hidden="true" />
  switch (status.kind) {
    case 'saved':
      label =
        view.savedAt === null ? text.status.saved : text.status.savedAt(clockTime(view.savedAt))
      break
    case 'dirty':
      label = text.status.dirty
      icon = <CircleDot aria-hidden="true" />
      break
    case 'saving':
      label = text.status.saving
      tone = 'busy'
      icon = <LoaderCircle aria-hidden="true" />
      break
    case 'missing':
    case 'error':
      label = status.kind === 'missing' ? text.status.missing : text.status.error
      tone = 'attention'
      icon = <CircleAlert aria-hidden="true" />
      break
    case 'unreadable':
      label = view.unsaved ? text.status.error : text.status.readOnly
      tone = 'attention'
      icon = <CircleAlert aria-hidden="true" />
      break
  }
  const warning = !view.unsaved
    ? null
    : view.draft.kind === 'failed'
      ? text.status.draftFailedDetail(view.draft.code)
      : view.draft.kind === 'too-large'
        ? text.status.draftTooLarge
        : null
  return (
    <p className="board-status" data-tone={tone} data-state={status.kind}>
      {icon}
      <span>{label}</span>
      {warning === null ? null : (
        <span className="board-status-warning" title={warning}>
          <ShieldAlert aria-hidden="true" />
          <span className="ui-visually-hidden">{warning}</span>
        </span>
      )}
    </p>
  )
}

/** A view (canvas or list) that did not load (offline, a new version): said there, with a retry. */
class CanvasBoundary extends Component<
  { children: ReactNode; onRetry: () => void; message?: string },
  { failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="board-message" role="alert">
        <p>{this.props.message ?? text.board.canvasFailed}</p>
        <Button
          size="sm"
          onClick={() => {
            this.props.onRetry()
          }}
        >
          {text.error.retry}
        </Button>
      </div>
    )
  }
}

function OpenBoard({
  buffer,
  head,
  path,
  announce,
  onFollow,
  local,
}: BoardScreenProps & {
  buffer: BoardBuffer
  head: (status?: ReactNode, tools?: ReactNode) => ReactNode
}) {
  const view = useSyncExternalStore(buffer.subscribe, buffer.getView)
  const board = useSyncExternalStore(buffer.subscribe, buffer.getBoard)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // A new lazy component on a retry: one that failed to load keeps its failure.
  const [canvas, setCanvas] = useState(() => ({ Canvas: lazy(loadCanvas), key: 0 }))
  const { Canvas } = canvas
  const [list, setList] = useState(() => ({ List: lazy(loadList), key: 0 }))
  const { List } = list
  const screen = useRef<HTMLDivElement>(null)
  const [shownAs, showAs] = useBoardView(local)
  /** The object "Mostrar no quadro" asked for, until the canvas has it in focus. */
  const [wanted, setWanted] = useState<string | null>(null)
  /** The object shown from the list holds the focus: its ring shows, however the list was used. */
  const [showing, setShowing] = useState(false)

  const change = useCallback(
    (next: Board) => {
      buffer.change(next)
    },
    [buffer],
  )

  // A change made elsewhere and joined with this one is said on the status line.
  useEffect(
    () =>
      buffer.onNotice((notice) => {
        announce(text.merged(notice.doubled), 'positive')
      }),
    [announce, buffer],
  )

  // The end-to-end tests' way to change the board as the person would (see TEST_CHANGE_EVENT).
  useEffect(() => {
    const element = screen.current
    if (element === null) return
    const onTestChange = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail
      if (typeof detail !== 'string') return
      const parsed = parseBoard(detail)
      if (parsed.ok) buffer.change(parsed.board)
    }
    element.addEventListener(TEST_CHANGE_EVENT, onTestChange)
    return () => {
      element.removeEventListener(TEST_CHANGE_EVENT, onTestChange)
    }
  }, [buffer])

  const choose = useCallback(
    (next: BoardView) => {
      setShowing(false)
      showAs(next)
    },
    [showAs],
  )
  const show = useCallback(
    (id: string) => {
      setWanted(id)
      choose('canvas')
    },
    [choose],
  )

  // "Mostrar no quadro": once the canvas draws the object, it takes the focus. Asked again each
  // frame: the canvas may still be loading, and React Flow keeps an object hidden until measured.
  useEffect(() => {
    if (wanted === null || shownAs !== 'canvas') return
    const started = performance.now()
    let frame = requestAnimationFrame(function seek() {
      const node = screen.current?.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(wanted)}"]`,
      )
      // Without preventScroll the browser scrolls React Flow's own box to the object, and the
      // canvas would draw beside where it is.
      node?.focus({ preventScroll: true })
      if (node !== null && node !== undefined && document.activeElement === node) {
        setWanted(null)
        setShowing(true)
        node.addEventListener(
          'blur',
          () => {
            setShowing(false)
          },
          { once: true },
        )
        return
      }
      if (performance.now() - started > SHOW_WAIT_MS) {
        setWanted(null)
        return
      }
      frame = requestAnimationFrame(seek)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [wanted, shownAs])

  const keepCopy = () => {
    setBusy(true)
    setFailure(null)
    buffer.keepCopy().then(
      (copy) => {
        setBusy(false)
        if (copy === null) return
        announce(text.keep.kept(boardName(copy)), 'positive')
        onFollow(copy)
      },
      () => {
        setBusy(false)
        setFailure(text.keep.failed)
      },
    )
  }

  const { status } = view
  const gone = status.kind === 'missing'
  const replaced = status.kind === 'unreadable' && view.unsaved
  const banner =
    gone || replaced ? (
      <div className="board-banner">
        <Notice
          tone="warning"
          role="status"
          title={gone ? text.missing.title : text.replaced.title}
        >
          <p>
            {replaced
              ? text.replaced.body
              : view.unsaved
                ? text.missing.body
                : text.missing.bodyClean}
          </p>
          {view.unsaved ? (
            <div className="board-actions">
              <Button size="sm" variant="primary" busy={busy} onClick={keepCopy}>
                {text.keep.saveCopy}
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  buffer.discard()
                }}
              >
                {text.keep.discard}
              </Button>
            </div>
          ) : null}
          {failure === null ? null : (
            <p className="board-failure" role="alert">
              {failure}
            </p>
          )}
        </Notice>
      </div>
    ) : null

  const viewChoice = (
    <SegmentedControl<BoardView>
      label={viewStrings.view}
      value={shownAs ?? 'canvas'}
      options={[
        { value: 'canvas', label: viewStrings.asCanvas },
        { value: 'list', label: viewStrings.asList },
      ]}
      onValueChange={choose}
    />
  )

  return (
    <div
      ref={screen}
      className="board"
      data-showing={showing ? '' : undefined}
      onKeyDown={(event) => {
        // Escape on the canvas gives the keyboard back to the pane: its title. (Something above
        // the screen marks every Escape as handled, so that mark is not asked; what the canvas
        // itself uses Escape for stops it there.)
        if (event.key !== 'Escape' || event.altKey || event.ctrlKey || event.metaKey) return
        if (!(event.target instanceof Element) || event.target.closest('.bc') === null) return
        screen.current?.querySelector<HTMLElement>('.board-title')?.focus()
      }}
    >
      {head(<SaveStatus view={view} />, viewChoice)}
      {banner}
      {status.kind === 'unreadable' && !view.unsaved ? (
        <Unopened reason={status.problem} />
      ) : shownAs === null ? (
        <p className="board-wait" role="status">
          <Spinner size={14} label={null} />
          {text.board.loadingCanvas}
        </p>
      ) : shownAs === 'list' ? (
        <CanvasBoundary
          key={list.key}
          message={viewStrings.failed}
          onRetry={() => {
            setList((current) => ({ List: lazy(loadList), key: current.key + 1 }))
          }}
        >
          <Suspense
            fallback={
              <p className="board-wait" role="status">
                <Spinner size={14} label={null} />
                {viewStrings.loading}
              </p>
            }
          >
            <List board={board} name={boardName(path)} onShow={show} />
          </Suspense>
        </CanvasBoundary>
      ) : (
        <CanvasBoundary
          key={canvas.key}
          onRetry={() => {
            setCanvas((current) => ({ Canvas: lazy(loadCanvas), key: current.key + 1 }))
          }}
        >
          <Suspense
            fallback={
              <p className="board-wait" role="status">
                <Spinner size={14} label={null} />
                {text.board.loadingCanvas}
              </p>
            }
          >
            <Canvas
              board={board}
              change={change}
              readOnly={buffer.readOnly()}
              label={text.board.canvas(boardName(path))}
            />
          </Suspense>
        </CanvasBoundary>
      )}
    </div>
  )
}
