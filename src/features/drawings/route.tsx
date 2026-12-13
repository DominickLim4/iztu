import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useModuleHost, usePane, type ScreenProps } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import { DRAWING_EXTENSION } from '@/vault'
import { Button, Spinner } from '@/ui'
import { drawingsLabels as text } from './labels'
import { drawingName, type DrawingLocation } from './places'
import { useDrawings } from './provider'
import { DrawingScreen } from './screen/DrawingScreen'

// A drawing in a pane: the open vault's drawings are made on first use (the provider's), with the
// same waiting and "did not load" screens as the shell's, then the drawing's screen with the notes'
// menu and rename field for its file. An address under '#/desenhos' that names no drawing goes to
// Início, as before the area moved.

export function DrawingRoute({ location, headingRef, paneChrome }: ScreenProps<DrawingLocation>) {
  const pane = usePane()
  useEffect(() => {
    if (location === null) pane.go({ name: 'home' }, { replace: true })
  }, [location, pane])
  if (location === null) return null
  return <Drawing path={location} headingRef={headingRef} paneChrome={paneChrome} />
}

function Drawing({
  path,
  headingRef,
  paneChrome,
}: {
  path: VaultPath
  headingRef: ScreenProps<DrawingLocation>['headingRef']
  paneChrome: ReactNode
}) {
  const { ensure, loaded } = useDrawings()
  const host = useModuleHost()
  const pane = usePane()
  const scheme = useSyncExternalStore(host.scheme.subscribe, host.scheme.get, host.scheme.get)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  /** The drawing being renamed in its title; another path (after the rename) is not. */
  const [renaming, setRenaming] = useState<VaultPath | null>(null)

  useEffect(() => {
    let current = true
    ensure().catch(() => {
      if (current) setFailed(true)
    })
    return () => {
      current = false
    }
  }, [ensure, attempt])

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

  if (loaded === null) {
    const retry = () => {
      setFailed(false)
      setAttempt((value) => value + 1)
    }
    const { OfflineHint } = host
    return (
      <div className="notes-loading" aria-busy={!failed}>
        <div className="notes-loading-tabs">{paneChrome}</div>
        <div className="notes-loading-body">
          <h1 ref={headingRef} tabIndex={-1}>
            {drawingName(path)}
          </h1>
          {failed ? (
            <div className="notes-loading-status" role="alert">
              <p>{text.loadFailed}</p>
              <OfflineHint onOnline={retry} />
              <Button size="sm" onClick={retry}>
                {text.retry}
              </Button>
            </div>
          ) : (
            <p className="notes-loading-status" role="status">
              <Spinner size={14} label={null} />
              {text.loading}
            </p>
          )}
        </div>
      </div>
    )
  }

  const { Menu, Rename } = host.files
  const title = drawingName(path)
  return (
    <DrawingScreen
      runtime={loaded.runtime}
      path={path}
      theme={scheme}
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
            extension={DRAWING_EXTENSION}
            label={text.renameLabel}
            className="drawing-title-field"
            onDone={() => {
              setRenaming(null)
            }}
          />
        ) : null
      }
      onRename={() => {
        setRenaming(path)
      }}
      onAppShortcut={host.shortcut}
      announce={announce}
      onFollow={(next) => {
        pane.go({ name: 'file', path: next }, { replace: true })
      }}
      onShowElsewhere={onShowElsewhere}
    />
  )
}
