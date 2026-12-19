import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { placeHref, useModuleHost, usePane, type ScreenProps } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import {
  deviceValue,
  useIndexData,
  useListSearch,
  useOpenVault,
  useSession,
  useToday,
} from '@/session'
import { Button, Spinner } from '@/ui'
import type { VaultIndex } from '@/vault'
import { createBoardIn, ensureBoards, loadedBoards, subscribeBoards } from './bridge'
import { BoardsList, type BoardsData } from './list/BoardsList'
import { boardItems } from './list/board-list'
import { BOARD_FILE_EXTENSION, boardName, isBoardPath, type BoardsLocation } from './places'
import { BoardScreen } from './screen/BoardScreen'
import { cameraKey, parseCameras } from './screen/camera'
import { BoardServicesContext, type BoardServices } from './screen/services'
import { boardsStrings as text } from './strings'
import './boards.css'

// Quadros as the shell loads it (on demand, from ./module): the list of the vault's boards at
// '#/quadros', a board at '#/quadros/<path>' with the notes' menu and rename field for its file.

export function BoardsRoute({ location, headingRef, paneChrome }: ScreenProps<BoardsLocation>) {
  if (location === null) return <List headingRef={headingRef} />
  return <OneBoard path={location} headingRef={headingRef} paneChrome={paneChrome} />
}

/** A board may appear or go in any folder; a note changing changes nothing here. */
function affectsBoards(changed: VaultPath[]): boolean {
  return changed.some((path) => isBoardPath(path) || !/\.md$/iu.test(path))
}

function List({ headingRef }: { headingRef: ScreenProps<BoardsLocation>['headingRef'] }) {
  const pane = usePane()
  const host = useModuleHost()
  const vault = useOpenVault()
  const [attempt, setAttempt] = useState(0)
  const read = useMemo(
    () => (index: VaultIndex) => index.tree(),
    // A new reader for each attempt: useIndexData reads again when its reader changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt],
  )
  const measured = useIndexData(read, affectsBoards)
  const [query, setQuery] = useListSearch(`boards:${vault.info.vaultId}`)
  const [creating, setCreating] = useState(false)
  // A new day turns "Hoje" into "Ontem" without waiting for a change.
  useToday()
  const now = new Date()

  const data: BoardsData =
    measured.status === 'ready'
      ? { status: 'ready', boards: boardItems(measured.value) }
      : measured.status === 'error'
        ? { status: 'error' }
        : { status: 'loading' }

  const open = useCallback(
    (path: VaultPath, beside: boolean) => {
      pane.go({ name: 'file', path }, beside ? { beside: true } : undefined)
    },
    [pane],
  )

  return (
    <BoardsList
      headingRef={headingRef}
      data={data}
      onRetry={() => {
        setAttempt((value) => value + 1)
      }}
      query={query}
      onQueryChange={setQuery}
      hrefOf={(path) => placeHref({ name: 'file', path })}
      onOpen={open}
      room={pane.room}
      creating={creating}
      onCreate={() => {
        setCreating(true)
        createBoardIn(null).then(
          (path) => {
            setCreating(false)
            open(path, false)
          },
          () => {
            setCreating(false)
            host.announce(text.createFailed, 'negative')
          },
        )
      }}
      now={now}
    />
  )
}

function OneBoard({
  path,
  headingRef,
  paneChrome,
}: {
  path: VaultPath
  headingRef: ScreenProps<BoardsLocation>['headingRef']
  paneChrome: ReactNode
}) {
  const runtime = useSyncExternalStore(subscribeBoards, loadedBoards, loadedBoards)
  const host = useModuleHost()
  const pane = usePane()
  const vault = useOpenVault()
  const session = useSession()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const vaultId = vault.info.vaultId
  // What the canvas asks of the app: the status line, the app's shortcuts, the notes' reader, the
  // camera kept on this device, and the files and notes a board points to (opened beside it).
  const services = useMemo<BoardServices>(
    () => ({
      path,
      announce: (message, tone) => {
        host.announce(message, tone)
      },
      shortcut: (event) => host.shortcut(event),
      apple: host.apple,
      markdown: host.markdown,
      cameras: deviceValue(host.local, cameraKey(vaultId), parseCameras),
      openFile: (file) => {
        pane.go(host.linkPlace(file), { beside: true })
      },
      resolveLink: (target) => {
        const index = session.index()
        return index === null ? Promise.resolve(null) : index.resolveLink(target, path)
      },
    }),
    [host, pane, path, session, vaultId],
  )
  /** The board being renamed in its title; another path (after the rename) is not. */
  const [renaming, setRenaming] = useState<VaultPath | null>(null)

  useEffect(() => {
    let current = true
    ensureBoards().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [attempt])

  const onShowElsewhere = useCallback(
    (shown: VaultPath) => pane.focusOther({ name: 'file', path: shown }),
    [pane],
  )
  const announce = useCallback(
    (message: string, tone: 'positive' | 'negative' = 'positive') => {
      host.announce(message, tone)
    },
    [host],
  )

  if (runtime === null) {
    const retry = () => {
      setFailed(false)
      setAttempt((value) => value + 1)
    }
    const { OfflineHint } = host
    return (
      <div className="board" aria-busy={!failed}>
        <header className="board-head">
          <h1 ref={headingRef} className="board-title" tabIndex={-1}>
            {boardName(path)}
          </h1>
          {paneChrome === null || paneChrome === undefined ? null : (
            <span className="board-chrome">{paneChrome}</span>
          )}
        </header>
        {failed ? (
          <div className="board-message" role="alert">
            <p>{text.loadFailed}</p>
            <OfflineHint onOnline={retry} />
            <Button size="sm" onClick={retry}>
              {text.retry}
            </Button>
          </div>
        ) : (
          <p className="board-wait" role="status">
            <Spinner size={14} label={null} />
            {text.board.loading}
          </p>
        )}
      </div>
    )
  }

  const { Menu, Rename } = host.files
  const title = boardName(path)
  return (
    <BoardServicesContext value={services}>
      <BoardScreen
        runtime={runtime}
        path={path}
        headingRef={headingRef}
        {...(paneChrome === null || paneChrome === undefined ? {} : { chrome: paneChrome })}
        fileMenu={
          renaming === path ? null : (
            <Menu
              path={path}
              title={title}
              onRename={() => {
                setRenaming(path)
              }}
            />
          )
        }
        renameField={
          renaming === path ? (
            <Rename
              path={path}
              title={title}
              extension={BOARD_FILE_EXTENSION}
              label={text.renameLabel}
              className="board-title-field"
              onDone={() => {
                setRenaming(null)
              }}
            />
          ) : null
        }
        onRename={() => {
          setRenaming(path)
        }}
        announce={announce}
        onFollow={(next) => {
          pane.go({ name: 'file', path: next }, { replace: true })
        }}
        onShowElsewhere={onShowElsewhere}
        local={host.local}
      />
    </BoardServicesContext>
  )
}
