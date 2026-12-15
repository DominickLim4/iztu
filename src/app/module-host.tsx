import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  getCommands,
  getModules,
  isAvailable,
  ModuleHostProvider,
  type LogChanges,
  type MarkdownNode,
  type ModuleHost,
  type NewsHold,
  type ModulePane,
  type OpenPanes,
} from '@/kernel'
import type { LocalStore } from '@/platform/types'
import { useOpenVault, useSession } from '@/session'
import { findByShortcut } from './commands/shortcuts'
import { useEventsHost, useLogVersion } from './events-host'
import { FILE_CHROME } from './file-chrome'
import { useFilesHost } from './files-host'
import { subjectLabel, topicOfRoute } from './focus-subject'
import { createModuleTrash, type TrashPort } from './module-trash'
import { NOTE_VIEWS, NoteViewsAppleContext } from './note-views'
import { useNavModeState } from './NavModeContext'
import { useNotesHost } from './notes-host'
import { OfflineHint } from './offline/OfflineContext'
import { usePanes } from './panes/panes-host'
import { useReadingState } from './ReadingContext'
import { useAnnounce, useAnnouncementHold } from './shell/Announcer'
import type { SidebarState } from './shell/sidebar-state'
import { createShellPort, ShellQuietProvider } from './shell-port'
import { useThemeController } from './theme/ThemeContext'
import { builtInThemeOf } from './theme/theme'
import { useTypedNotes } from './typed-notes-host'

// The app's side of the module host port (src/kernel/host.ts): a module's screen announces on the
// app's status line, records through the app's event log, shows the app's offline notice, keeps
// what it needs on the device, reads Markdown as the notes do, learns the theme shown (and follows
// its scheme), draws a note with the notes' reader and writer (whose code it may ask for ahead),
// sees the panes open now (each lends itself here, `useLentPane`), lets the app's shortcuts answer
// in an editor that takes the keys, shows a file of its own with the notes' menu and rename field,
// learns this device's id in the log, when the log changed (`logChanges`), whether this device
// celebrates and whether news is held now, and what a focus session started now would be about
// (the focused pane's subject, as its module says), changes the window's arrangement for a while
// and asks the frame to keep quiet (`shell`: no numbers, no menu bar row, news held until a break),
// and moves a folder of its own to the trash. The trash is the module's own: `ModuleScope` lends
// it with the module's folders around its screen and its provider; anywhere else it moves nothing.

type Reader = (markdown: string) => MarkdownNode

let reader: Promise<Reader> | null = null

/** The notes' Markdown codec, kept once it arrived; a failed load is forgotten, so the next loads. */
function loadMarkdown(): Promise<Reader> {
  reader ??= import('@/features/notes/markdown/codec').then(
    (codec) => codec.parseMarkdown,
    (error: unknown) => {
      reader = null
      throw error
    },
  )
  return reader
}

/** The panes open now, as the panes lend themselves (`lend`) and the host shows them (`view`). */
function createOpenPanes(): { view: OpenPanes; lend: (pane: ModulePane) => () => void } {
  const byId = new Map<string, ModulePane>()
  const listeners = new Set<() => void>()
  let list: readonly ModulePane[] = []
  const changed = () => {
    list = [...byId.values()]
    for (const listener of [...listeners]) listener()
  }
  return {
    view: {
      list: () => list,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    lend: (pane) => {
      byId.set(pane.id, pane)
      changed()
      return () => {
        if (byId.get(pane.id) !== pane) return
        byId.delete(pane.id)
        changed()
      }
    },
  }
}

/** The log's version as a store: a module reads it without a new host at each change. */
function createLogChanges(): { view: LogChanges; set: (version: number) => void } {
  let version = 0
  const listeners = new Set<() => void>()
  return {
    view: {
      version: () => version,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    set: (next) => {
      if (next === version) return
      version = next
      for (const listener of [...listeners]) listener()
    },
  }
}

/** The news held now and the breaks so far as a store: a module follows them without a new host. */
function createNewsHold(): { view: NewsHold; set: (holding: boolean, breaks: number) => void } {
  let now = { holding: false, breaks: 0 }
  const listeners = new Set<() => void>()
  return {
    view: {
      holding: () => now.holding,
      breaks: () => now.breaks,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    set: (holding, breaks) => {
      if (holding === now.holding && breaks === now.breaks) return
      now = { holding, breaks }
      for (const listener of [...listeners]) listener()
    },
  }
}

const LendPaneContext = createContext<((pane: ModulePane) => () => void) | null>(null)

/**
 * Lends `pane` to the module host while it is shown (src/app/panes/Workspace.tsx): providers see it
 * in `host.panes`. Outside the app's module host, nothing.
 */
export function useLentPane(pane: ModulePane): void {
  const lend = useContext(LendPaneContext)
  useEffect(() => lend?.(pane), [lend, pane])
}

/** What every scope shares: the host without its trash, and what a trash moves with. */
interface HostParts {
  shared: Omit<ModuleHost, 'trash' | 'recordExt'>
  port: TrashPort
  /** The app's writer of the log, for the `ext` events of a module's own kinds. */
  record: EventsHostRecord
}

type EventsHostRecord = ReturnType<typeof useEventsHost>['record']

const HostPartsContext = createContext<HostParts | null>(null)

/** No folder: the trash of what is not a module's screen or provider. */
const NO_FOLDERS: readonly string[] = []

export function AppModuleHost({
  local,
  apple,
  sidebar,
  children,
}: {
  local: LocalStore
  /** ⌘ instead of Ctrl in the shortcut hints of the notes' views. */
  apple: boolean
  /** The sidebar's state on this device, which `shell` reads and arranges. */
  sidebar: SidebarState
  children: ReactNode
}) {
  const announce = useAnnounce()
  const events = useEventsHost()
  const theme = useThemeController()
  const { fs } = useOpenVault()
  const session = useSession()
  const panes = usePanes()
  const catalog = useTypedNotes()
  const { actions } = useFilesHost()
  // Read when a screen asks, so a new notes host never makes a new host for the screens.
  const { ensure, loaded, types } = useNotesHost()
  const ensureNotes = useRef(ensure)
  useLayoutEffect(() => {
    ensureNotes.current = ensure
  })
  const [openPanes] = useState(createOpenPanes)
  const [logChanges] = useState(createLogChanges)
  const logVersion = useLogVersion()
  useLayoutEffect(() => {
    logChanges.set(logVersion)
  }, [logChanges, logVersion])
  const reading = useReadingState()
  const [newsHold] = useState(createNewsHold)
  const { holding, breaks, setHolding } = useAnnouncementHold()
  useLayoutEffect(() => {
    newsHold.set(holding, breaks)
  }, [newsHold, holding, breaks])
  // The window's arrangement and the frame's quiet, lent as `shell`; fed what lives here.
  const [shellPort] = useState(() => createShellPort(sidebar))
  const navMode = useNavModeState()
  const panels = loaded?.runtime.panels ?? null
  useLayoutEffect(
    () => shellPort.feed({ panes: panes.store, room: panes.capacity, panels, navMode, types }),
    [navMode, panels, panes.capacity, panes.store, shellPort, types],
  )
  const quiet = useSyncExternalStore(shellPort.subscribeQuiet, shellPort.quietNow)
  // News that is not an error waits for the next break while a module holds it.
  useEffect(() => {
    setHolding(quiet.news)
  }, [quiet.news, setHolding])
  const parts = useMemo<HostParts>(
    () => ({
      shared: {
        announce,
        record: (make) => events.record((log, device) => make(log, device)),
        OfflineHint,
        local,
        markdown: loadMarkdown,
        // Read when asked, so a change of theme never makes a new host for the screens.
        builtInTheme: () => {
          const { theme: shown, resolved } = theme.getSnapshot()
          return builtInThemeOf(shown, resolved)
        },
        notes: {
          ...NOTE_VIEWS,
          // A failure is the view's to say, when it shows.
          prefetch: () => {
            ensureNotes.current().catch(() => undefined)
          },
        },
        apple,
        panes: openPanes.view,
        scheme: {
          get: () => theme.getSnapshot().resolved,
          subscribe: (listener) => theme.subscribe(listener),
        },
        // The app's keys first, in an editor that takes the keys (the canvas of a drawing).
        shortcut: (event) => {
          const command = findByShortcut(event, getCommands().filter(isAvailable), apple)
          if (command === undefined) return false
          void command.run()
          return true
        },
        files: FILE_CHROME,
        device: () => events.device(),
        subjectHere: () => {
          const layout = panes.store.getSnapshot()
          const route = layout.panes.find((pane) => pane.id === layout.focused)?.route
          if (route === undefined) return Promise.resolve(null)
          return topicOfRoute(route, catalog, session.index())
        },
        subjectLabel: (subject) => subjectLabel(subject, catalog),
        linkPlace: (path) => {
          const found = catalog.lessonAt(path)
          return found === null
            ? { name: 'file', path }
            : { name: 'lesson', course: found.course.dir, lesson: found.lesson.target }
        },
        logChanges: logChanges.view,
        // Read when asked, so turning Comemorações on or off never makes a new host.
        celebrations: () => reading.getSnapshot().prefs.celebrations,
        newsHold: newsHold.view,
        shell: shellPort.port,
      },
      port: {
        fs,
        // As a folder deleted from the notes' tree: saved first, its tabs closed, the panes on it
        // sent back, "Desfazer" in the report (named by `label`).
        trash: (path, label) => actions.trash(path, 'dir', { label }),
      },
      record: events.record,
    }),
    [
      actions,
      announce,
      apple,
      catalog,
      events,
      fs,
      local,
      logChanges,
      newsHold,
      openPanes,
      panes.store,
      reading,
      session,
      shellPort,
      theme,
    ],
  )
  return (
    <HostPartsContext value={parts}>
      <LendPaneContext value={openPanes.lend}>
        <NoteViewsAppleContext value={apple}>
          <ShellQuietProvider value={quiet}>
            <ModuleScope folders={NO_FOLDERS} module={null}>
              {children}
            </ModuleScope>
          </ShellQuietProvider>
        </NoteViewsAppleContext>
      </LendPaneContext>
    </HostPartsContext>
  )
}

/**
 * An `ext` event of the module `module`'s own kind '<module>.<name>', recorded by `record`: only for
 * a name the module declares in its `ext` (the log refuses any kind the registry does not list, as
 * a second guard). Outside a module (`module` null), nothing is written.
 */
function moduleExtWriter(module: string | null, record: EventsHostRecord): ModuleHost['recordExt'] {
  return (name, data) => {
    const declared = module === null ? undefined : getModules().byId(module)?.ext
    if (module === null || declared?.includes(name) !== true) {
      return Promise.reject(new Error(`"${name}" is not an ext kind of ${module ?? 'no module'}`))
    }
    return record((log, device) => log.newExtEvent({ kind: `${module}.${name}`, data }, device))
  }
}

/**
 * The module host as a module's own parts see it: its trash moves only folders below `folders`
 * (the module's `folders`, a stable list), and it records only the `ext` events of `module`'s own
 * kinds. With no folders it moves nothing; with no module it records no `ext`.
 */
export function ModuleScope({
  folders,
  module,
  children,
}: {
  folders: readonly string[]
  /** The module's id; null for what is no module's. */
  module: string | null
  children: ReactNode
}) {
  const parts = useContext(HostPartsContext)
  if (parts === null) throw new Error('ModuleScope needs the AppModuleHost above it')
  const host = useMemo<ModuleHost>(
    () => ({
      ...parts.shared,
      trash: createModuleTrash(parts.port, folders),
      recordExt: moduleExtWriter(module, parts.record),
    }),
    [folders, module, parts],
  )
  return <ModuleHostProvider host={host}>{children}</ModuleHostProvider>
}

/** The folders a module keeps, as a stable list for its scope. */
export function foldersOf(definition: { folders?: readonly string[] }): readonly string[] {
  return definition.folders ?? NO_FOLDERS
}
