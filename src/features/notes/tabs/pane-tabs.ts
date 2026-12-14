import type { PaneTab, PaneTabs, PaneTabsHome, PaneTabState, TypedNotes } from '@/kernel'
import type { VaultPath } from '@/platform/types'
import type { NoteBuffer } from '@/features/notes/buffer/note-buffer'
import { shownTitle, type NoteTitles } from '@/features/notes/slots'
import { readStoredTabs } from './stored-tabs'
import type { NotesWorkspace } from '@/features/notes/workspace/workspace'

// The open notes as the shell's tabs (`paneTabsSlot`): each pane's group of tabs, drawn by the shell
// above whatever the pane shows. Light on purpose, so the shell has it from the first screen: until
// the notes' code comes, the tabs are those this device kept; afterwards, the workspace's, with the
// state of each note (unsaved, in conflict). Closing, moving or adopting a tab loads the notes first.

/** What the tabs need of the loaded notes. */
export interface LoadedTabs {
  workspace: NotesWorkspace
  /** Own titles of plain notes ('Aula #1'), shown instead of file names. */
  titles: NoteTitles
}

export interface NotesTabsOptions {
  /** The tabs this device kept for the vault, as read before the notes' code came. */
  saved: unknown
  /** Titles of typed notes (lessons, roadmaps…), shown instead of file names. */
  types: TypedNotes
  /** Loads the notes for the open vault, with their tabs restored. */
  load: () => Promise<LoadedTabs>
  home?: PaneTabsHome
}

export interface NotesTabs extends PaneTabs {
  /** The notes came: their workspace keeps the tabs from now on. */
  attach(loaded: LoadedTabs): void
  dispose(): void
}

const NO_TABS: readonly PaneTab[] = []

function stateOf(buffer: NoteBuffer | null): PaneTabState | undefined {
  if (buffer === null) return undefined
  const view = buffer.getView()
  const kind = view.status.kind
  if (kind === 'conflict' || kind === 'missing' || kind === 'error') return 'alert'
  return view.unsaved ? 'unsaved' : undefined
}

function sameTabs(a: readonly PaneTab[], b: readonly PaneTab[]): boolean {
  return (
    a.length === b.length &&
    a.every((tab, index) => {
      const other = b[index]
      return tab.key === other?.key && tab.title === other.title && tab.state === other.state
    })
  )
}

export function createNotesTabs(options: NotesTabsOptions): NotesTabs {
  const stored = readStoredTabs(options.saved)
  let loaded: LoadedTabs | null = null
  const listeners = new Set<() => void>()
  const shown = new Map<string, readonly PaneTab[]>()
  /** The buffers listened to, so a tab's dot follows its note's state. */
  const buffers = new Map<NoteBuffer, () => void>()
  const stops: (() => void)[] = []
  let disposed = false

  const notify = () => {
    for (const listener of [...listeners]) listener()
  }

  const bufferOf = (path: VaultPath): NoteBuffer | null => {
    const entry = loaded?.workspace.getSnapshot().entries.get(path)
    return entry?.kind === 'ready' ? entry.buffer : null
  }

  /** Listens to the buffers of the open notes, and to no other. */
  const followBuffers = () => {
    const open = new Set<NoteBuffer>()
    for (const entry of loaded?.workspace.getSnapshot().entries.values() ?? []) {
      if (entry.kind === 'ready') open.add(entry.buffer)
    }
    for (const [buffer, stop] of buffers) {
      if (open.has(buffer)) continue
      stop()
      buffers.delete(buffer)
    }
    for (const buffer of open) {
      if (!buffers.has(buffer)) buffers.set(buffer, buffer.subscribe(notify))
    }
  }

  stops.push(options.types.subscribe(notify))

  const tabs = {
    tabs(pane: string): readonly PaneTab[] {
      const paths = loaded
        ? (loaded.workspace.getSnapshot().groups.get(pane)?.tabs ?? [])
        : (stored.get(pane) ?? [])
      const titles = loaded?.titles ?? null
      const next = paths.map((path): PaneTab => {
        const state = stateOf(bufferOf(path))
        return {
          key: path,
          title: shownTitle(options.types.get(path), path, titles?.titleOf(path) ?? null),
          place: { name: 'note', path },
          hint: path,
          ...(state === undefined ? {} : { state }),
        }
      })
      const before = shown.get(pane) ?? NO_TABS
      if (sameTabs(before, next)) return before
      shown.set(pane, next)
      return next
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    attach(next: LoadedTabs): void {
      if (disposed || loaded !== null) return
      loaded = next
      stops.push(
        next.workspace.subscribe(() => {
          followBuffers()
          notify()
        }),
        next.titles.subscribe(notify),
      )
      followBuffers()
      notify()
    },

    async close(_pane: string, keys: readonly string[]): Promise<readonly string[]> {
      const { workspace } = await ready()
      const results = await Promise.all(keys.map((key) => workspace.close(key)))
      return keys.filter((_, index) => results[index]?.closed !== true)
    },

    async discard(_pane: string, keys: readonly string[]): Promise<void> {
      const { workspace } = await ready()
      for (const key of keys) workspace.discard(key)
    },

    move(_pane: string, key: string, to: number): void {
      void ready().then(({ workspace }) => {
        workspace.move(key, to)
      })
    },

    async adopt(pane: string, key: string, at: number): Promise<void> {
      const { workspace } = await ready()
      workspace.moveTab(key, pane, at)
    },

    dispose(): void {
      disposed = true
      for (const stop of stops) stop()
      for (const stop of buffers.values()) stop()
      buffers.clear()
      listeners.clear()
    },

    ...(options.home === undefined ? {} : { home: options.home }),
  }

  /** The notes, loaded (and attached) first. */
  const ready = async (): Promise<LoadedTabs> => {
    const result = await options.load()
    tabs.attach(result)
    return result
  }

  return tabs
}
