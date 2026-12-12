import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { ModuleHostProvider, type MarkdownNode, type ModuleHost } from '@/kernel'
import type { LocalStore } from '@/platform/types'
import { useOpenVault } from '@/session'
import { useEventsHost } from './events-host'
import { useFilesHost } from './files-host'
import { createModuleTrash, type TrashPort } from './module-trash'
import { NOTE_VIEWS, NoteViewsAppleContext } from './note-views'
import { OfflineHint } from './offline/OfflineContext'
import { useAnnounce } from './shell/Announcer'
import { useThemeController } from './theme/ThemeContext'
import { builtInThemeOf } from './theme/theme'

// The app's side of the module host port (src/kernel/host.ts): a module's screen announces on the
// app's status line, records through the app's event log, shows the app's offline notice, keeps
// what it needs on the device, reads Markdown as the notes do, learns the theme shown, draws a note
// with the notes' reader and writer, and moves a folder of its own to the trash. The trash is the
// module's own: `ModuleScope` lends it with the module's folders around its screen and its
// provider; anywhere else it moves nothing.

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

/** What every scope shares: the host without its trash, and what a trash moves with. */
interface HostParts {
  shared: Omit<ModuleHost, 'trash'>
  port: TrashPort
}

const HostPartsContext = createContext<HostParts | null>(null)

/** No folder: the trash of what is not a module's screen or provider. */
const NO_FOLDERS: readonly string[] = []

export function AppModuleHost({
  local,
  apple,
  children,
}: {
  local: LocalStore
  /** ⌘ instead of Ctrl in the shortcut hints of the notes' views. */
  apple: boolean
  children: ReactNode
}) {
  const announce = useAnnounce()
  const events = useEventsHost()
  const theme = useThemeController()
  const { fs } = useOpenVault()
  const { actions } = useFilesHost()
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
        notes: NOTE_VIEWS,
      },
      port: {
        fs,
        // As a folder deleted from the notes' tree: saved first, its tabs closed, the panes on it
        // sent back, "Desfazer" in the report (named by `label`).
        trash: (path, label) => actions.trash(path, 'dir', { label }),
      },
    }),
    [actions, announce, events, fs, local, theme],
  )
  return (
    <HostPartsContext value={parts}>
      <NoteViewsAppleContext value={apple}>
        <ModuleScope folders={NO_FOLDERS}>{children}</ModuleScope>
      </NoteViewsAppleContext>
    </HostPartsContext>
  )
}

/**
 * The module host as a module's own parts see it: its trash moves only folders below `folders`
 * (the module's `folders`, a stable list). With none, it moves nothing.
 */
export function ModuleScope({
  folders,
  children,
}: {
  folders: readonly string[]
  children: ReactNode
}) {
  const parts = useContext(HostPartsContext)
  if (parts === null) throw new Error('ModuleScope needs the AppModuleHost above it')
  const host = useMemo<ModuleHost>(
    () => ({ ...parts.shared, trash: createModuleTrash(parts.port, folders) }),
    [folders, parts],
  )
  return <ModuleHostProvider host={host}>{children}</ModuleHostProvider>
}

/** The folders a module keeps, as a stable list for its scope. */
export function foldersOf(definition: { folders?: readonly string[] }): readonly string[] {
  return definition.folders ?? NO_FOLDERS
}
